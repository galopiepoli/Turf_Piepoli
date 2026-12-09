package main

import (
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"regexp"
	"sort"
	"strings"
	"time"
	"unicode"

	"golang.org/x/net/html"
	"golang.org/x/text/unicode/norm"
)

const registryHost = "https://www.studbook.org.ar"
const registryName = "Stud Book Argentino"

type registryMeeting struct {
	id, date, track, url string
}

var (
	daySlug        = regexp.MustCompile(`^(\d{4})(\d\d)(\d\d)-`)
	registryRef    = regexp.MustCompile(`^/ejemplares/perfil/([0-9]+)/([a-zA-Z0-9_-]+)/?$`)
	registryTime   = regexp.MustCompile(`^(\d{1,2})'([0-5]\d)"(\d\d)/100$`)
	distanceMeters = regexp.MustCompile(`(\d{3,4})\s*m`)
	yearSuffix     = regexp.MustCompile(`\s*\([0-9]{4}(\s*[-–/]\s*[0-9]{2,4})?\)\s*$`)
)

func registryMeetings(doc *html.Node) []registryMeeting {
	var found []registryMeeting
	for _, a := range tag(doc, "a") {
		href := attr(a, "href")
		if !strings.HasPrefix(href, "/reuniones/detalle/") {
			continue
		}
		parts := strings.Split(href, "/")
		if len(parts) != 5 || num(parts[3]) < 1 {
			continue
		}
		ymd := daySlug.FindStringSubmatch(parts[4])
		if len(ymd) == 0 {
			continue
		}
		date := iso(strings.Join(ymd[1:], "-"))
		track := value(first(cls(a, "box-hipo")), "label")
		switch strings.ToLower(track) {
		case "", "palermo", "san isidro":
			continue
		case "la plata":
			track = "La Plata"
		}
		if date != "" {
			found = append(found, registryMeeting{parts[3], date, track, registryHost + href})
		}
	}
	return found
}

func syncRegistry(save func(Race) error) error {
	today := arDay()
	seen := make(map[string]bool)
	var meetings []registryMeeting
	var issues []error
	for _, month := range []time.Time{today, today.AddDate(0, 0, 1-today.Day()).AddDate(0, -1, 0)} {
		link := fmt.Sprintf("%s/reuniones?anio=%d&mes=%d", registryHost, month.Year(), month.Month())
		doc, err := page(link)
		if err != nil {
			issues = append(issues, err)
			continue
		}
		for _, m := range registryMeetings(doc) {
			if !seen[m.id] && m.date >= day(today.AddDate(0, 0, -45)) && m.date <= day(today.AddDate(0, 0, 21)) {
				seen[m.id] = true
				meetings = append(meetings, m)
			}
		}
	}
	sort.Slice(meetings, func(i, j int) bool { return meetings[i].date > meetings[j].date })
	regional, plata := 0, 0
	for _, m := range meetings {
		if m.track == "La Plata" {
			if plata >= 8 || m.date < day(today.AddDate(0, 0, -14)) {
				continue
			}
			plata++
		} else {
			if regional >= 28 {
				continue
			}
			regional++
		}
		doc, err := page(m.url)
		if err != nil {
			issues = append(issues, err)
			continue
		}
		races := registryRaces(doc, m)
		if len(races) == 0 && m.track != "La Plata" && m.date >= day(today) {
			races = []Race{{ID: "sb:meeting:" + m.id, Track: m.track, Date: m.date, Name: "Reunión programada", Status: "CALENDARIO", URL: m.url, Publisher: registryName}}
		}
		for _, r := range races {
			err = save(r)
			if err != nil {
				issues = append(issues, err)
			}
		}
		time.Sleep(160 * time.Millisecond)
	}
	return errors.Join(issues...)
}

func registryRaces(doc *html.Node, m registryMeeting) []Race {
	var out []Race
	pane := first(cls(doc, "carreras"))
	// Select the meeting content rather than the similarly named navigation links.
	for _, n := range cls(doc, "carreras") {
		if n.Data == "section" && len(cls(n, "carrera-cabecera-numero")) > 0 {
			pane = n
			break
		}
	}
	headings := all(pane, func(n *html.Node) bool {
		return hasClass(n, "carrera-cabecera-titulo") || n.Data == "table" && hasClass(n, "table-striped") && hasClass(n, "data")
	})
	var r Race
	for _, n := range headings {
		if n.Data == "h2" {
			r = Race{}
			order := num(digits.FindString(value(n, "carrera-cabecera-numero")))
			if order == 0 {
				continue
			}
			info := n.Parent
			meters := distanceMeters.FindStringSubmatch(value(info, "carrera-distancia-grupo"))
			if len(meters) == 0 {
				continue
			}
			r = Race{ID: fmt.Sprintf("sb:%s:%d", m.id, order), Track: m.track, Date: m.date, Number: order,
				Name: value(info, "carrera-cabecera-premio-nombre"), Hour: value(info, "carrera-cabecera-hora"),
				Surface:  strings.ToUpper(value(first(cls(info, "carrera-cabecera-metadato-pista")), "carrera-cabecera-metadato-valor")),
				Going:    value(first(cls(info, "carrera-cabecera-metadato-estado")), "carrera-cabecera-metadato-valor"),
				Distance: num(meters[1]), URL: m.url + fmt.Sprintf("#r%d", order), Publisher: registryName, Status: "PROGRAMA"}
			if parts := registryTime.FindStringSubmatch(value(info, "carrera-distancia-tiempo")); len(parts) > 0 {
				r.Time = fmt.Sprintf("%02d:%s:%s", num(parts[1]), parts[2], parts[3])
			}
			for _, td := range tag(first(cls(info, "carrera-cabecera-datos")), "td") {
				if raw := txt(td); strings.HasPrefix(raw, "Condición:") {
					r.Condition = strings.TrimSpace(strings.TrimPrefix(raw, "Condición:"))
					break
				}
			}
			for _, a := range cls(info, "btn-video") {
				if r.ReplayID = replayID(attr(a, "data-video")); r.ReplayID != "" {
					break
				}
			}
			if m.track == "La Plata" {
				r.ID = fmt.Sprintf("lp:%s:%d", m.date, order)
			}
			continue
		}
		if r.Name == "" {
			continue
		}
		r.Entries = registryEntries(n)
		if len(r.Entries) == 0 {
			continue
		}
		for _, h := range r.Entries {
			if h.Position == 1 {
				r.Status = "RESULTADO_OFICIAL"
				break
			}
		}
		out = append(out, r)
		r = Race{}
	}
	return out
}

func registryEntries(table *html.Node) []Entry {
	rows := tag(table, "tr")
	if len(rows) < 2 {
		return nil
	}
	header := tag(rows[0], "th")
	if len(header) < 10 || txt(header[2]) != "Ejemplar" {
		return nil
	}
	result := txt(header[0]) == "P" && txt(header[1]) == "O"
	program := strings.HasPrefix(txt(header[0]), "8 últimas") && txt(header[1]) == "O"
	if !result && !program {
		return nil
	}
	jockey, trainer := -1, -1
	for i, h := range header {
		switch txt(h) {
		case "Jockey":
			jockey = i
		case "Entrenador":
			trainer = i
		}
	}
	if jockey < 5 || trainer != jockey+2 {
		return nil
	}
	var entries []Entry
	for _, row := range rows[1:] {
		c := cells(row)
		if len(c) != len(header) || trainer+1 >= len(c) {
			continue
		}
		horses := tag(c[2], "a")
		if len(horses) == 0 {
			continue
		}
		match := registryRef.FindStringSubmatch(attr(horses[0], "href"))
		if len(match) == 0 {
			continue
		}
		h := Entry{HorseID: "sb:" + match[1], RegistryID: match[1], Horse: txt(horses[0]),
			CampaignURL: registryHost + "/ejemplares/performance/" + match[1] + "/" + match[2],
			Bib:         txt(c[1]), Sex: txt(c[3]), Coat: txt(c[4]), Age: txt(c[5]),
			Jockey: txt(c[jockey]), Weight: txt(c[jockey+1]), Trainer: txt(c[trainer]),
			Stable: txt(first(tag(c[trainer+1], "a")))}
		if h.Horse == "" {
			continue
		}
		if result {
			h.Position = num(txt(c[0]))
			if h.Position == 0 {
				h.Status = txt(c[0])
			}
			h.BodyWeight = txt(c[6])
			if trainer+4 < len(c) {
				h.Margin = txt(c[trainer+2])
				h.TrailingMargin = txt(c[trainer+3])
				h.Odds = txt(c[trainer+4])
			}
		} else {
			h.Form = txt(c[0])
			if len(horses) >= 3 {
				h.Sire = txt(horses[1])
				h.Dam = txt(horses[2])
			}
			for _, a := range cls(c[0], "performance") {
				link := endpoint(registryHost, attr(a, "href"))
				if link != "" && strings.HasPrefix(link, registryHost+"/reuniones/carrera/") {
					h.Recent = append(h.Recent, FormLink{Label: txt(a), URL: link})
				}
			}
		}
		entries = append(entries, h)
	}
	return entries
}

func normalizeLabel(text string) string {
	var b strings.Builder
	for _, r := range norm.NFD.String(strings.ToUpper(text)) {
		if unicode.IsLetter(r) || unicode.IsNumber(r) {
			b.WriteRune(r)
		}
	}
	return b.String()
}

func (s store) saveRegistryPlata(r Race) error {
	if r.Track != "La Plata" || r.Number == 0 || len(r.Entries) == 0 {
		return nil
	}
	data, err := json.Marshal(r)
	if err != nil {
		return err
	}
	_, err = s.db.Exec(`INSERT INTO supplemental_races VALUES(?,?)
	 ON CONFLICT(race_id) DO UPDATE SET data=excluded.data
	 WHERE json_extract(supplemental_races.data,'$.Status')!='RESULTADO_OFICIAL'
	 OR json_extract(excluded.data,'$.Status')='RESULTADO_OFICIAL'`, r.ID, string(data))
	return err
}

func loadSupplements(tx *sql.Tx, byID map[string]int, out *snapshot) error {
	rows, err := tx.Query("SELECT data FROM supplemental_races")
	if err != nil {
		return err
	}
	defer rows.Close()
	for rows.Next() {
		var payload string
		var r Race
		if err = rows.Scan(&payload); err != nil {
			return err
		}
		if err = json.Unmarshal([]byte(payload), &r); err != nil {
			return err
		}
		if i, ok := byID[r.ID]; ok {
			mergeRegistryPlata(&out.Races[i], r)
		} else {
			for i := range r.Entries {
				r.Entries[i].HorseID = "lp:" + strings.ToUpper(r.Entries[i].Horse)
			}
			out.Races = append(out.Races, r)
		}
	}
	return rows.Err()
}

func mergeRegistryPlata(primary *Race, secondary Race) {
	a, b := normalizeLabel(yearSuffix.ReplaceAllString(primary.Name, "")), normalizeLabel(yearSuffix.ReplaceAllString(secondary.Name, ""))
	if a == "" || a != b || primary.Distance == 0 || primary.Distance != secondary.Distance {
		return
	}
	byHorse := make(map[string]Entry)
	for _, h := range secondary.Entries {
		byHorse[normalizeLabel(h.Horse)] = h
	}
	matched := 0
	for _, h := range primary.Entries {
		if _, ok := byHorse[normalizeLabel(h.Horse)]; ok {
			matched++
		}
	}
	if matched == 0 && len(primary.Entries) > 0 {
		return
	}
	primary.SupplementURL = secondary.URL
	useResult := primary.Status != "RESULTADO_OFICIAL" && secondary.Status == "RESULTADO_OFICIAL"
	if useResult {
		// Require every classified horse from the secondary result to appear in the published program.
		validated := make(map[string]bool)
		for _, h := range primary.Entries {
			validated[normalizeLabel(h.Horse)] = true
		}
		for _, h := range secondary.Entries {
			if h.Position > 0 && len(validated) > 0 && !validated[normalizeLabel(h.Horse)] {
				useResult = false
				break
			}
		}
	}
	if primary.Surface == "" {
		primary.Surface = secondary.Surface
	}
	if primary.Going == "" {
		primary.Going = secondary.Going
	}
	if primary.ReplayID == "" {
		primary.ReplayID = secondary.ReplayID
	}
	if useResult {
		primary.Status = secondary.Status
		primary.ResultURL = secondary.URL
		primary.Time = secondary.Time
		if len(primary.Entries) == 0 {
			primary.Entries = append([]Entry(nil), secondary.Entries...)
			for i := range primary.Entries {
				primary.Entries[i].HorseID = "lp:" + strings.ToUpper(primary.Entries[i].Horse)
			}
		}
	}
	for i, h := range primary.Entries {
		other, ok := byHorse[normalizeLabel(h.Horse)]
		if !ok {
			continue
		}
		h.RegistryID = other.RegistryID
		h.CampaignURL = other.CampaignURL
		if h.Sire == "" {
			h.Sire = other.Sire
			h.Dam = other.Dam
		}
		if h.BodyWeight == "" {
			h.BodyWeight = other.BodyWeight
		}
		if len(h.Recent) == 0 {
			h.Recent = other.Recent
		}
		if useResult {
			h.Position, h.Status, h.Odds, h.Margin, h.TrailingMargin = other.Position, other.Status, other.Odds, other.Margin, other.TrailingMargin
		}
		primary.Entries[i] = h
	}
	sort.SliceStable(primary.Entries, func(i, j int) bool {
		a, b := primary.Entries[i].Position, primary.Entries[j].Position
		return a > 0 && (b == 0 || a < b)
	})
}
