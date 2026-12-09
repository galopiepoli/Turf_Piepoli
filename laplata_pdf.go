package main

import (
	"bytes"
	"errors"
	"fmt"
	"io"
	"net/http"
	"regexp"
	"strings"

	"github.com/ledongthuc/pdf"
)

type lpPosition struct {
	position      int
	horse, status string
}
type lpResult struct {
	name, time, prize string
	distance          int
	provisional       bool
	positions         map[int]lpPosition
}

var (
	lpDate       = regexp.MustCompile(`Reunión del día:\s*(\d{1,2}/\d{1,2}/\d{4})`)
	lpHeading    = regexp.MustCompile(`^\s*(\d+)\s*[ªa°]\s*Carrera\s*(.*?)\s+\(\s+[^)]*\)\s+Dist\.:\s*(\d+)\s*m\.\s*Tiempo:\s*([0-9:.]+)`)
	lpFirstPrize = regexp.MustCompile(`Pago al 1º:\s*([0-9.]+)`)
)

func fetchLPResults(link, date string) (map[int]lpResult, error) {
	req, e := http.NewRequest("GET", link, nil)
	if e != nil {
		return nil, e
	}
	req.Header.Set("User-Agent", "TurfPiepoli/0.1 (consulta de resultados hípicos)")
	res, e := client.Do(req)
	if e != nil {
		return nil, e
	}
	defer res.Body.Close()
	if res.StatusCode != 200 {
		return nil, fmt.Errorf("HTTP %d · %s", res.StatusCode, link)
	}
	const limit = 12 << 20
	b, e := io.ReadAll(io.LimitReader(res.Body, limit+1))
	if e != nil {
		return nil, e
	}
	if len(b) > limit {
		return nil, errors.New("PDF de resultados demasiado grande")
	}
	return parseLPResults(b, date)
}

func parseLPResults(b []byte, date string) (results map[int]lpResult, err error) {
	defer func() {
		if recover() != nil {
			results = nil
			err = errors.New("estructura PDF de La Plata no reconocida")
		}
	}()
	p, e := pdf.NewReader(bytes.NewReader(b), int64(len(b)))
	if e != nil {
		return nil, e
	}
	results = map[int]lpResult{}
	if p.NumPage() > 60 {
		return nil, errors.New("demasiadas páginas en el PDF de resultados")
	}
	for i := 1; i <= p.NumPage(); i++ {
		rows := map[int][]pdf.Text{}
		for _, g := range p.Page(i).Content().Text {
			if g.S != "�" {
				y := int(g.Y + 0.5)
				rows[y] = append(rows[y], g)
			}
		}
		r := lpResult{positions: map[int]lpPosition{}}
		order := 0
		verifiedDate := false
		for _, row := range rows {
			var line, position, bib, horse strings.Builder
			for _, g := range row {
				line.WriteString(g.S)
				switch {
				case g.X >= 34 && g.X < 42:
					position.WriteString(g.S)
				case g.X >= 57 && g.X < 65:
					bib.WriteString(g.S)
				case g.X >= 72 && g.X < 100:
					horse.WriteString(g.S)
				}
			}
			text := line.String()
			if found := lpDate.FindStringSubmatch(text); len(found) > 0 {
				verifiedDate = iso(found[1]) == date
			}
			if strings.Contains(text, "Sin Actualizar") {
				r.provisional = true
			}
			if found := lpHeading.FindStringSubmatch(text); len(found) > 0 {
				order = num(found[1])
				r.name = found[2]
				r.distance = num(found[3])
				r.time = found[4]
			}
			if found := lpFirstPrize.FindStringSubmatch(text); len(found) > 0 {
				r.prize = found[1]
			}
			n := num(bib.String())
			pos := strings.TrimSpace(position.String())
			if n > 0 && horse.Len() > 0 && (num(pos) > 0 || pos == "NC") {
				r.positions[n] = lpPosition{position: num(pos), horse: strings.TrimSpace(horse.String()), status: pos}
			}
		}
		if verifiedDate && order > 0 && len(r.positions) > 0 {
			results[order] = r
		}
	}
	if len(results) == 0 {
		return nil, errors.New("PDF de La Plata sin clasificaciones verificables")
	}
	return results, nil
}

func applyLPResult(r *Race, result lpResult) bool {
	if !strings.EqualFold(strings.TrimSpace(r.Name), strings.TrimSpace(result.name)) || r.Distance != result.distance {
		return false
	}
	matches, winner := 0, false
	for _, e := range r.Entries {
		if p, ok := result.positions[num(e.Bib)]; ok && strings.EqualFold(e.Horse, p.horse) {
			matches++
			if p.position == 1 {
				winner = true
			}
		}
	}
	if !winner || matches != len(result.positions) {
		return false
	}
	r.Time = result.time
	if result.prize != "" {
		r.Prize = "Al primero: " + result.prize
	}
	r.Status = "RESULTADO_OFICIAL"
	if result.provisional {
		r.Status = "RESULTADO_PUBLICADO"
	}
	for i, e := range r.Entries {
		if p, ok := result.positions[num(e.Bib)]; ok && strings.EqualFold(e.Horse, p.horse) {
			r.Entries[i].Position = p.position
			if p.status == "NC" {
				r.Entries[i].Status = "NO CORRIÓ"
			}
		}
	}
	return true
}
