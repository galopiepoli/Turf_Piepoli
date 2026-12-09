package main

import (
	"database/sql"
	"fmt"
	"strings"
	"time"

	"golang.org/x/net/html"
)

const puntaResults = "https://hipodromolapunta.com.ar/index.php?module=resultados&action=resultados_lista"
const mendozaCards = "https://hipodromodemendoza.com.ar/carta-de-inscripcion/"

type RegionalDocument struct{ Track, Date, Title, Kind, URL string }

func puntaDocuments() ([]RegionalDocument, error) {
	p, err := page(puntaResults)
	if err != nil {
		return nil, err
	}
	var docs []RegionalDocument
	for _, row := range tag(first(cls(p, "busca-reunion")), "tr") {
		c := cells(row)
		if len(c) != 2 {
			continue
		}
		d := iso(txt(c[1]))
		a := first(tag(c[0], "a"))
		if a == nil || d == "" {
			continue
		}
		href := attr(a, "href")
		if !strings.HasPrefix(href, "uploads/resultados/") || !strings.HasSuffix(strings.ToLower(href), ".pdf") {
			continue
		}
		link := endpoint(puntaResults, href)
		if link != "" {
			docs = append(docs, RegionalDocument{"La Punta", d, txt(a), "Resultados oficiales", link})
		}
	}
	return docs, nil
}

func mendozaDocuments() ([]RegionalDocument, error) {
	p, err := page(mendozaCards)
	if err != nil {
		return nil, err
	}
	cards := links(p, mendozaCards, "/carta-de-inscripcion-n-")
	var docs []RegionalDocument
	var issue error
	for i, card := range cards {
		if i == 5 {
			break
		}
		d, e := page(card)
		if e != nil {
			issue = e
			continue
		}
		source := first(all(d, func(n *html.Node) bool { return n.Data == "meta" && attr(n, "property") == "article:published_time" }))
		var published string
		if source != nil {
			if date, _, ok := strings.Cut(attr(source, "content"), "T"); ok {
				published = iso(date)
			}
		}
		title := txt(first(tag(d, "h1")))
		if title == "" {
			continue
		}
		for _, link := range links(d, card, "/wp-content/uploads/") {
			if strings.HasSuffix(strings.ToLower(link), ".pdf") {
				docs = append(docs, RegionalDocument{"Mendoza", published, title, "Carta de inscripción · fecha de publicación", link})
				break
			}
		}
		time.Sleep(140 * time.Millisecond)
	}
	return docs, issue
}

func (s store) syncDocuments(source string, collect func() ([]RegionalDocument, error)) {
	s.record(source, "", "Sincronizando documentos…")
	docs, err := collect()
	count := 0
	for _, d := range docs {
		_, e := s.db.Exec(`INSERT INTO regional_documents VALUES(?,?,?,?,?)
		 ON CONFLICT(url) DO UPDATE SET date=excluded.date,title=excluded.title,kind=excluded.kind`, d.URL, d.Track, d.Date, d.Title, d.Kind)
		if e != nil {
			err = e
			continue
		}
		count++
	}
	msg := fmt.Sprintf("%d documentos oficiales", count)
	success := ""
	if err != nil {
		msg += " · " + err.Error()
	} else if count > 0 {
		success = stamp()
	}
	s.record(source, success, msg)
}

func loadDocuments(tx *sql.Tx, out *snapshot) error {
	rows, err := tx.Query("SELECT track,date,title,kind,url FROM regional_documents ORDER BY date DESC,track,title")
	if err != nil {
		return err
	}
	defer rows.Close()
	for rows.Next() {
		var doc RegionalDocument
		if err = rows.Scan(&doc.Track, &doc.Date, &doc.Title, &doc.Kind, &doc.URL); err != nil {
			return err
		}
		out.Documents = append(out.Documents, doc)
	}
	return rows.Err()
}
