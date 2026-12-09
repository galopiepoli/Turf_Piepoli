package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"time"

	"golang.org/x/net/html"
	"golang.org/x/net/html/charset"
)

const siBase = "https://hipodromosanisidro.com"
const palBase = "https://old.palermo.com.ar"
const lpBase = "https://www.hipodromolaplata.gba.gov.ar"

type Race struct {
	ID, Track, Date, Name, Hour, Surface, Condition, Status, Time, URL, Document, Prize, Record string
	Publisher, SupplementURL, ResultURL, Going                                                  string `json:",omitempty"`
	ReplayID                                                                                    string `json:",omitempty"`
	Number, Distance                                                                            int
	Entries                                                                                     []Entry
}
type Entry struct {
	HorseID, Horse, Jockey, Trainer, Stable, Weight, BodyWeight, Age, Sex, Coat, Sire, Dam, Form, Odds, Margin, Status, Bib string
	RegistryID, CampaignURL, TrailingMargin                                                                                 string     `json:",omitempty"`
	Recent                                                                                                                  []FormLink `json:",omitempty"`
	Position                                                                                                                int
}
type FormLink struct{ Label, URL string }
type object = map[string]any

func str(v any) string {
	switch x := v.(type) {
	case string:
		return strings.TrimSpace(x)
	case float64:
		return strconv.FormatFloat(x, 'f', -1, 64)
	default:
		return ""
	}
}
func num(s string) int              { n, _ := strconv.Atoi(strings.TrimSpace(s)); return n }
func obj(v any) object              { x, _ := v.(map[string]any); return x }
func list(v any) []any              { x, _ := v.([]any); return x }
func get(m object, k string) string { return str(m[k]) }

var client = &http.Client{Timeout: 22 * time.Second}

func page(link string) (*html.Node, error) {
	req, err := http.NewRequest("GET", link, nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("User-Agent", "TurfPiepoli/0.1 (consulta de resultados hípicos)")
	res, err := client.Do(req)
	if err != nil {
		return nil, err
	}
	defer res.Body.Close()
	if res.StatusCode != 200 {
		return nil, fmt.Errorf("HTTP %d · %s", res.StatusCode, link)
	}
	reader, err := charset.NewReader(io.LimitReader(res.Body, 12<<20), res.Header.Get("Content-Type"))
	if err != nil {
		return nil, err
	}
	return html.Parse(reader)
}
func all(n *html.Node, f func(*html.Node) bool) (out []*html.Node) {
	if n == nil {
		return nil
	}
	var visit func(*html.Node)
	visit = func(x *html.Node) {
		if x.Type == html.ElementNode && f(x) {
			out = append(out, x)
		}
		for c := x.FirstChild; c != nil; c = c.NextSibling {
			visit(c)
		}
	}
	visit(n)
	return
}
func attr(n *html.Node, key string) string {
	for _, a := range n.Attr {
		if a.Key == key {
			return a.Val
		}
	}
	return ""
}
func raw(n *html.Node) string {
	var b strings.Builder
	var visit func(*html.Node)
	visit = func(x *html.Node) {
		if x.Type == html.TextNode {
			b.WriteString(x.Data)
		}
		for c := x.FirstChild; c != nil; c = c.NextSibling {
			visit(c)
		}
	}
	if n != nil {
		visit(n)
	}
	return b.String()
}
func txt(n *html.Node) string { return strings.Join(strings.Fields(raw(n)), " ") }
func hasClass(n *html.Node, name string) bool {
	for _, c := range strings.Fields(attr(n, "class")) {
		if c == name {
			return true
		}
	}
	return false
}
func cls(n *html.Node, name string) []*html.Node {
	return all(n, func(x *html.Node) bool { return hasClass(x, name) })
}
func first(nodes []*html.Node) *html.Node {
	if len(nodes) > 0 {
		return nodes[0]
	}
	return nil
}
func value(n *html.Node, name string) string { return txt(first(cls(n, name))) }
func endpoint(base, href string) string {
	b, e := url.Parse(base)
	if e != nil {
		return ""
	}
	u, e := b.Parse(href)
	if e != nil || u.Hostname() != b.Hostname() || u.Scheme != "https" {
		return ""
	}
	return u.String()
}
func links(n *html.Node, base, path string) []string {
	found := map[string]bool{}
	var out []string
	for _, a := range all(n, func(n *html.Node) bool { return n.Data == "a" && strings.Contains(attr(n, "href"), path) }) {
		u := endpoint(base, attr(a, "href"))
		if u != "" && !found[u] {
			found[u] = true
			out = append(out, u)
		}
	}
	return out
}
func last(s string) string { return s[strings.LastIndex(s, "/")+1:] }
func iso(s string) string {
	for _, layout := range []string{"2006-01-02", "02/01/2006", "2/1/2006"} {
		if d, e := time.Parse(layout, s); e == nil {
			return d.Format("2006-01-02")
		}
	}
	return ""
}
func arDay() time.Time       { return time.Now().In(time.FixedZone("Argentina", -3*3600)) }
func day(t time.Time) string { return t.Format("2006-01-02") }
func siProps(n *html.Node) (object, error) {
	s := first(all(n, func(x *html.Node) bool { return x.Data == "script" && attr(x, "data-page") == "app" }))
	var doc object
	if err := json.Unmarshal([]byte(raw(s)), &doc); err != nil {
		return nil, errors.New("formato del programa de San Isidro no reconocido")
	}
	return obj(doc["props"]), nil
}
func syncSI(save func(Race) error) error {
	root, err := page(siBase + "/")
	if err != nil {
		return err
	}
	programs := links(root, siBase, "/programacion/programa-oficial/")
	today, err := page(siBase + "/programacion/calendario/hoy")
	if err == nil {
		programs = append(programs, links(today, siBase, "/programacion/programa-oficial/")...)
		if props, e := siProps(today); e == nil {
			for _, d := range []string{get(props, "fecha"), get(obj(props["proximaReunion"]), "fecha")} {
				if iso(d) != "" {
					programs = append(programs, siBase+"/programacion/programa-oficial/"+d)
				}
			}
		}
	}
	if len(programs) == 0 {
		return errors.New("sin programas publicados en los enlaces oficiales")
	}
	seen := map[string]bool{}
	var issues []error
	for i := 0; i < len(programs) && len(seen) < 12; i++ {
		link := programs[i]
		d := iso(last(link))
		if d == "" || seen[d] {
			continue
		}
		seen[d] = true
		p, e := page(link)
		if e != nil {
			issues = append(issues, e)
			continue
		}
		props, e := siProps(p)
		if e != nil {
			issues = append(issues, e)
			continue
		}
		near := obj(props["vecinas"])
		for _, k := range []string{"anterior", "siguiente"} {
			nd := get(near, k)
			if iso(nd) != "" && !seen[nd] && nd >= day(arDay().AddDate(0, 0, -31)) && nd <= day(arDay().AddDate(0, 0, 10)) {
				programs = append(programs, siBase+"/programacion/programa-oficial/"+nd)
			}
		}
		meeting := obj(props["reunion"])
		if len(list(meeting["premios"])) == 0 {
			continue
		}
		if iso(get(meeting, "fecha")) != d {
			issues = append(issues, fmt.Errorf("fecha no coincide · %s", link))
			continue
		}
		for _, v := range list(meeting["premios"]) {
			p := obj(v)
			order := num(get(p, "orden"))
			detail := obj(p["condicion_detalles"])
			r := Race{ID: fmt.Sprintf("si:%s:%d", d, order), Track: "San Isidro", Date: d, Number: order, Name: get(p, "nombre"), Hour: get(p, "hora"), Distance: num(get(detail, "distancia")), Surface: get(detail, "pista"), Condition: get(p, "condicion"), Status: get(p, "estado"), Time: get(p, "tiempo_oficial"), ReplayID: replayID(get(p, "video_url")), URL: link, Prize: get(obj(p["bolsa_distribucion"]), "total_bolsa"), Record: get(p, "pista_record")}
			for _, k := range []string{"inscripciones", "inscripciones_retiradas"} {
				for _, item := range list(p[k]) {
					h := obj(item)
					id := get(h, "ejemplar_id")
					if id == "" || id == "0" {
						continue
					}
					status := get(h, "estado")
					if k == "inscripciones_retiradas" {
						status = "RETIRADO"
					}
					r.Entries = append(r.Entries, Entry{HorseID: "si:" + id, Horse: get(h, "ejemplar_nombre"), Jockey: get(h, "jockey"), Trainer: get(h, "cuidador"), Stable: get(h, "caballeriza"), Weight: get(h, "jockey_kilos"), BodyWeight: get(h, "ejemplar_peso"), Age: get(h, "ejemplar_edad"), Sex: get(h, "ejemplar_sexo"), Coat: get(h, "ejemplar_pelaje"), Sire: get(h, "ejemplar_padre"), Dam: get(h, "ejemplar_madre"), Form: get(h, "ejemplar_performance"), Odds: get(h, "pagaria"), Margin: get(h, "distancia"), Status: status, Bib: get(h, "orden"), Position: num(get(h, "puesto"))})
				}
			}
			if e = save(r); e != nil {
				issues = append(issues, e)
			}
		}
	}
	return errors.Join(issues...)
}

func cells(n *html.Node) (out []*html.Node) {
	for c := n.FirstChild; c != nil; c = c.NextSibling {
		if c.Type == html.ElementNode && c.Data == "td" {
			out = append(out, c)
		}
	}
	return
}
func tag(n *html.Node, name string) []*html.Node {
	return all(n, func(x *html.Node) bool { return x.Data == name })
}

var youTubeID = regexp.MustCompile(`^[A-Za-z0-9_-]{11}$`)

// replayID accepts the official program's bare ID or a direct YouTube video URL.
func replayID(value string) string {
	value = strings.TrimSpace(value)
	if youTubeID.MatchString(value) {
		return value
	}
	u, err := url.Parse(value)
	if err != nil || u.Scheme != "https" || u.User != nil || u.Port() != "" {
		return ""
	}
	var id string
	switch strings.ToLower(u.Hostname()) {
	case "youtu.be":
		id = strings.Trim(u.Path, "/")
	case "youtube.com", "www.youtube.com", "m.youtube.com", "www.youtube-nocookie.com":
		if u.Path == "/watch" {
			id = u.Query().Get("v")
		} else {
			prefix, path, _ := strings.Cut(strings.Trim(u.Path, "/"), "/")
			if prefix == "embed" || prefix == "live" || prefix == "shorts" {
				id = path
			}
		}
	}
	if youTubeID.MatchString(id) {
		return id
	}
	return ""
}

func palRace(link string) (Race, error) {
	p, err := page(link)
	if err != nil {
		return Race{}, err
	}
	headings := cls(p, "ruta")
	r := Race{ID: "pal:" + last(link), Track: "Palermo", URL: link}
	for _, h := range headings {
		title := txt(first(tag(h, "h2")))
		if strings.HasPrefix(title, "Nro.") {
			a, b, ok := strings.Cut(strings.TrimPrefix(title, "Nro."), " - ")
			if ok {
				r.Number = num(a)
				r.Name = b
			}
			break
		}
	}
	for _, t := range cls(p, "tabla_ver_caballo") {
		for _, row := range tag(t, "tr") {
			c := cells(row)
			if len(c) == 8 && iso(txt(c[1])) != "" {
				r.Date = iso(txt(c[1]))
				r.Hour = txt(c[2])
				r.Distance = num(txt(c[3]))
				r.Surface = strings.TrimSpace(strings.Split(txt(c[4]), "|")[0])
				r.Time = txt(c[5])
				r.Condition = txt(c[6])
				r.Prize = txt(c[7])
				for _, a := range tag(c[0], "a") {
					if id := replayID(attr(a, "href")); id != "" {
						r.ReplayID = id
						break
					}
				}
			}
			horse := first(all(row, func(x *html.Node) bool { return x.Data == "a" && strings.Contains(attr(x, "href"), "/ver-caballo/") }))
			if horse == nil || len(c) != 10 {
				continue
			}
			id := last(attr(horse, "href"))
			w, b, _ := strings.Cut(txt(c[8]), "/")
			r.Entries = append(r.Entries, Entry{HorseID: "pal:" + id, Horse: txt(horse), Position: num(txt(c[0])), Status: txt(c[0]), Bib: txt(c[1]), Margin: txt(c[4]), Jockey: txt(c[5]), Trainer: txt(c[6]), Stable: txt(c[7]), Weight: w, BodyWeight: b, Odds: txt(c[9])})
		}
	}
	if r.Name == "" || r.Date == "" || r.Number == 0 {
		return r, fmt.Errorf("carrera de Palermo sin encabezado válido · %s", link)
	}
	r.Status = "PROGRAMA"
	for _, h := range r.Entries {
		if h.Position > 0 {
			r.Status = "RESULTADO_OFICIAL"
			break
		}
	}
	return r, nil
}

var months = []string{"enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"}

func syncPal(save func(Race) error) error {
	calendar := palBase + "/es/turf/calendario-de-carreras"
	p, e := page(calendar)
	if e != nil {
		return e
	}
	type meeting struct{ date, link string }
	var meetings []meeting
	var issues []error
	for _, h := range cls(p, "calendario_mes_nombre") {
		pieces := strings.Fields(strings.ToLower(txt(h)))
		if len(pieces) != 2 {
			continue
		}
		month := 0
		for i, m := range months {
			if m == pieces[0] {
				month = i + 1
			}
		}
		if month == 0 {
			continue
		}
		parent := h.Parent
		for _, days := range cls(parent, "calendario_dias_numeros") {
			for _, li := range tag(days, "li") {
				d := fmt.Sprintf("%s-%02d-%02d", pieces[1], month, num(txt(li)))
				if iso(d) == "" || d < day(arDay().AddDate(0, 0, -31)) || d > day(arDay().AddDate(0, 0, 21)) {
					continue
				}
				urls := links(li, calendar, "/ver-dia/")
				if len(urls) > 0 {
					meetings = append(meetings, meeting{d, urls[0]})
					continue
				}
				if hasClass(li, "proxima_carrera") && d >= day(arDay()) {
					if e := save(Race{ID: "pal:meeting:" + d, Track: "Palermo", Date: d, Name: "Reunión programada", URL: calendar, Status: "CALENDARIO"}); e != nil {
						issues = append(issues, e)
					}
				}
			}
		}
	}
	sort.Slice(meetings, func(i, j int) bool { return meetings[i].date > meetings[j].date })
	if len(meetings) > 4 {
		meetings = meetings[:4]
	}
	for _, m := range meetings {
		p, e := page(m.link)
		if e != nil {
			issues = append(issues, e)
			continue
		}
		for _, link := range links(p, m.link, "/ver-carrera/") {
			r, e := palRace(link)
			if e == nil {
				e = save(r)
			}
			if e != nil {
				issues = append(issues, e)
			}
			time.Sleep(170 * time.Millisecond)
		}
	}
	return errors.Join(issues...)
}

var digits = regexp.MustCompile(`^([0-9]+)`)

func syncLP(save func(Race) error) error {
	base := lpBase + "/h/index.php"
	p, e := page(base)
	if e != nil {
		return e
	}
	meetings := links(p, base, "busqueda.php?")
	sort.Slice(meetings, func(i, j int) bool {
		a, _ := url.Parse(meetings[i])
		b, _ := url.Parse(meetings[j])
		return a.Query().Get("fecha") > b.Query().Get("fecha")
	})
	seen := map[string]bool{}
	var issues []error
	for _, link := range meetings {
		u, _ := url.Parse(link)
		d := iso(u.Query().Get("fecha"))
		if d == "" || d < day(arDay().AddDate(0, 0, -12)) || d > day(arDay().AddDate(0, 0, 12)) || seen[d] {
			continue
		}
		seen[d] = true
		p, e := page(link)
		if e != nil {
			issues = append(issues, e)
			continue
		}
		var document string
		ds := links(p, link, d+"_resultado.pdf")
		if len(ds) > 0 {
			document = ds[0]
		}
		var results map[int]lpResult
		if document != "" {
			results, e = fetchLPResults(document, d)
			if e != nil {
				issues = append(issues, fmt.Errorf("%s · %w", document, e))
			}
		}
		menus := cls(p, "menuProg")
		urls := links(first(menus), link, "busqueda.php?")
		if len(urls) == 0 {
			e = save(Race{ID: "lp:meeting:" + d, Track: "La Plata", Date: d, Name: "Reunión programada", URL: link, Document: document, Status: "CALENDARIO"})
			if e != nil {
				issues = append(issues, e)
			}
			continue
		}
		for _, rLink := range urls {
			ru, _ := url.Parse(rLink)
			number := num(ru.Query().Get("numeroPremio"))
			if ru.Query().Get("fecha") != d || number < 1 {
				continue
			}
			racePage := p
			if rLink != link {
				racePage, e = page(rLink)
				time.Sleep(170 * time.Millisecond)
				if e != nil {
					issues = append(issues, e)
					continue
				}
			}
			g := first(cls(racePage, "grillaGeneral"))
			name := strings.TrimSpace(strings.TrimPrefix(value(g, "nomCarrera"), "Premio:"))
			if name == "" {
				continue
			}
			r := Race{ID: fmt.Sprintf("lp:%s:%d", d, number), Track: "La Plata", Date: d, Number: number, Name: name, Hour: value(g, "hora"), Distance: num(digits.FindString(value(g, "distanciaSinImg"))), Status: "PROGRAMA", URL: rLink, Document: document, Record: value(g, "record")}
			opts := cls(g, "condicion")
			if len(opts) > 1 {
				r.Condition = txt(opts[1])
			}
			for _, tr := range tag(g, "tr") {
				c := cells(tr)
				if len(c) != 9 {
					continue
				}
				horse := value(c[3], "txtNegrita")
				bib := value(c[2], "mandil")
				if horse == "" || bib == "" {
					continue
				}
				sire, dam, _ := strings.Cut(value(c[3], "padreMadre"), " - ")
				r.Entries = append(r.Entries, Entry{HorseID: "lp:" + strings.ToUpper(horse), Horse: horse, Bib: bib, Form: txt(c[1]), Stable: value(c[0], "txtleft"), Sire: sire, Dam: dam, Coat: txt(c[4]), Age: txt(c[5]), Weight: txt(c[6]), Jockey: txt(c[7]), Trainer: txt(c[8])})
			}
			if result, ok := results[number]; ok && !applyLPResult(&r, result) {
				issues = append(issues, fmt.Errorf("PDF y programa difieren en carrera %d del %s", number, d))
			}
			if e := save(r); e != nil {
				issues = append(issues, e)
			}
		}
	}
	if len(seen) == 0 {
		issues = append(issues, errors.New("calendario de La Plata sin enlaces vigentes"))
	}
	return errors.Join(issues...)
}
