package main

import (
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"time"

	_ "modernc.org/sqlite"
)

const schema = `
PRAGMA journal_mode=WAL;
PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS races(
 id TEXT PRIMARY KEY, track TEXT NOT NULL, date TEXT NOT NULL, number INTEGER NOT NULL,
 source TEXT NOT NULL, updated TEXT NOT NULL, data TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS races_by_date ON races(date,track,number);
CREATE TABLE IF NOT EXISTS horses(id TEXT PRIMARY KEY, name TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS entries(
 race_id TEXT REFERENCES races(id) ON DELETE CASCADE,
 horse_id TEXT REFERENCES horses(id), jockey TEXT NOT NULL, trainer TEXT NOT NULL,
 position INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY(race_id,horse_id)
);
CREATE INDEX IF NOT EXISTS entries_horse ON entries(horse_id);
CREATE TABLE IF NOT EXISTS supplemental_races(
 race_id TEXT PRIMARY KEY,
 data TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS regional_documents(
 url TEXT PRIMARY KEY,
 track TEXT NOT NULL,
 date TEXT NOT NULL,
 title TEXT NOT NULL,
 kind TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS source_state(
 track TEXT PRIMARY KEY, checked TEXT NOT NULL, success TEXT NOT NULL, message TEXT NOT NULL
);`

type store struct{ db *sql.DB }

func stamp() string { return time.Now().UTC().Format(time.RFC3339) }
func (s store) save(r Race) error {
	if r.Track == "La Plata" && r.Publisher == registryName {
		return s.saveRegistryPlata(r)
	}
	if r.ID == "" || iso(r.Date) == "" || r.Name == "" || r.URL == "" {
		return fmt.Errorf("carrera inválida · %s", r.URL)
	}
	entries := r.Entries
	r.Entries = nil
	tx, err := s.db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	var old string
	err = tx.QueryRow("SELECT data FROM races WHERE id=?", r.ID).Scan(&old)
	if err != nil && !errors.Is(err, sql.ErrNoRows) {
		return err
	}
	if old != "" {
		var previous Race
		if json.Unmarshal([]byte(old), &previous) == nil {
			if r.ReplayID == "" {
				r.ReplayID = previous.ReplayID
			}
			downgrade := previous.Status == "RESULTADO_OFICIAL" && r.Status != "RESULTADO_OFICIAL"
			if downgrade || (previous.Status == "RESULTADO_PUBLICADO" && r.Status == "PROGRAMA") {
				return nil
			}
		}
		if len(entries) == 0 && r.Number > 0 {
			var count int
			if e := tx.QueryRow("SELECT count(*) FROM entries WHERE race_id=?", r.ID).Scan(&count); e != nil {
				return e
			}
			if count > 0 {
				return fmt.Errorf("se conservaron las inscripciones anteriores · %s", r.URL)
			}
		}
	}
	data, err := json.Marshal(r)
	if err != nil {
		return err
	}
	_, err = tx.Exec(`INSERT INTO races VALUES(?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET
 track=excluded.track,date=excluded.date,number=excluded.number,source=excluded.source,updated=excluded.updated,data=excluded.data`,
		r.ID, r.Track, r.Date, r.Number, r.URL, stamp(), string(data))
	if err != nil {
		return err
	}
	if r.Number > 0 {
		if _, err = tx.Exec("DELETE FROM races WHERE date=? AND track=? AND number=0", r.Date, r.Track); err != nil {
			return err
		}
	} else {
		if _, err = tx.Exec("DELETE FROM races WHERE id=? AND EXISTS(SELECT 1 FROM races WHERE date=? AND track=? AND number>0)", r.ID, r.Date, r.Track); err != nil {
			return err
		}
	}
	if _, err = tx.Exec("DELETE FROM entries WHERE race_id=?", r.ID); err != nil {
		return err
	}
	seen := map[string]bool{}
	for _, e := range entries {
		if e.Horse == "" || e.HorseID == "" || seen[e.HorseID] {
			continue
		}
		seen[e.HorseID] = true
		if _, err = tx.Exec("INSERT INTO horses VALUES(?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name", e.HorseID, e.Horse); err != nil {
			return err
		}
		b, _ := json.Marshal(e)
		if _, err = tx.Exec("INSERT INTO entries VALUES(?,?,?,?,?,?)", r.ID, e.HorseID, e.Jockey, e.Trainer, e.Position, string(b)); err != nil {
			return err
		}
	}
	return tx.Commit()
}

type SourceState struct{ Track, Checked, Success, Message string }
type snapshot struct {
	Today     string
	Races     []Race
	Sources   []SourceState
	Documents []RegionalDocument
}

func (s store) snapshot() (snapshot, error) {
	out := snapshot{Today: day(arDay()), Races: []Race{}, Sources: []SourceState{}, Documents: []RegionalDocument{}}
	byID := map[string]int{}
	tx, err := s.db.Begin()
	if err != nil {
		return out, err
	}
	defer tx.Rollback()
	rows, err := tx.Query("SELECT data FROM races ORDER BY date DESC, track, number")
	if err != nil {
		return out, err
	}
	for rows.Next() {
		var data string
		var r Race
		if err = rows.Scan(&data); err == nil {
			err = json.Unmarshal([]byte(data), &r)
		}
		if err != nil {
			rows.Close()
			return out, err
		}
		byID[r.ID] = len(out.Races)
		out.Races = append(out.Races, r)
	}
	if err = rows.Err(); err != nil {
		rows.Close()
		return out, err
	}
	rows.Close()
	rows, err = tx.Query("SELECT race_id,data FROM entries ORDER BY position=0,position,CAST(json_extract(data,'$.Bib') AS INTEGER),horse_id")
	if err != nil {
		return out, err
	}
	for rows.Next() {
		var id, data string
		var e Entry
		if err = rows.Scan(&id, &data); err == nil {
			err = json.Unmarshal([]byte(data), &e)
		}
		if err != nil {
			rows.Close()
			return out, err
		}
		i, ok := byID[id]
		if ok {
			out.Races[i].Entries = append(out.Races[i].Entries, e)
		}
	}
	if err = rows.Err(); err != nil {
		rows.Close()
		return out, err
	}
	rows.Close()
	if err = loadSupplements(tx, byID, &out); err != nil {
		return out, err
	}
	sort.SliceStable(out.Races, func(i, j int) bool {
		a, b := out.Races[i], out.Races[j]
		if a.Date != b.Date {
			return a.Date > b.Date
		}
		if a.Track != b.Track {
			return a.Track < b.Track
		}
		return a.Number < b.Number
	})
	if err = loadDocuments(tx, &out); err != nil {
		return out, err
	}
	rows, err = tx.Query("SELECT track,checked,success,message FROM source_state ORDER BY track")
	if err != nil {
		return out, err
	}
	defer rows.Close()
	for rows.Next() {
		var state SourceState
		if err = rows.Scan(&state.Track, &state.Checked, &state.Success, &state.Message); err != nil {
			return out, err
		}
		out.Sources = append(out.Sources, state)
	}
	return out, rows.Err()
}

func (s store) syncAll() {
	var workers sync.WaitGroup
	for _, source := range []struct {
		name string
		run  func(func(Race) error) error
	}{{"San Isidro", syncSI}, {"Palermo", syncPal}, {"La Plata", syncLP}, {registryName, syncRegistry}} {
		workers.Add(1)
		go func() {
			defer workers.Done()
			count := 0
			s.record(source.name, "", "Sincronizando…")
			e := source.run(func(r Race) error {
				if err := s.save(r); err != nil {
					return err
				}
				count++
				return nil
			})
			switch {
			case e == nil && count > 0:
				s.record(source.name, stamp(), fmt.Sprintf("%d registros consultados", count))
			case e == nil:
				s.record(source.name, "", "La fuente no publicó registros compatibles")
			default:
				msg := strings.Split(e.Error(), "\n")[0]
				s.record(source.name, "", fmt.Sprintf("%d registros consultados · %s", count, msg))
			}
		}()
	}
	workers.Add(2)
	go func() { defer workers.Done(); s.syncDocuments("Hipódromo La Punta", puntaDocuments) }()
	go func() { defer workers.Done(); s.syncDocuments("Hipódromo de Mendoza", mendozaDocuments) }()
	workers.Wait()
}
func (s store) record(track, success, message string) {
	_, err := s.db.Exec(`INSERT INTO source_state VALUES(?,?,?,?) ON CONFLICT(track) DO UPDATE SET
 checked=excluded.checked,success=COALESCE(NULLIF(excluded.success,''),source_state.success),message=excluded.message`, track, stamp(), success, message)
	if err != nil {
		log.Print(err)
	}
}

func openStore(dataDir string) (store, error) {
	if err := os.MkdirAll(dataDir, 0700); err != nil {
		return store{}, err
	}
	db, err := sql.Open("sqlite", filepath.Join(dataDir, "turf.sqlite"))
	if err != nil {
		return store{}, err
	}
	db.SetMaxOpenConns(1)
	if _, err = db.Exec(schema); err != nil {
		db.Close()
		return store{}, err
	}
	return store{db}, nil
}

func (s store) schedule() {
	for {
		s.syncAll()
		time.Sleep(45 * time.Minute)
	}
}
