package main

import (
	"strings"
	"testing"

	"golang.org/x/net/html"
)

func TestRegistryMeetingAndResult(t *testing.T) {
	calendar, _ := html.Parse(strings.NewReader(`<a href="/reuniones/detalle/789/20261210-tandil-11"><div class="box-hipo"><span class="label">Tandil</span></div></a>`))
	meetings := registryMeetings(calendar)
	if len(meetings) != 1 || meetings[0].track != "Tandil" || meetings[0].date != "2026-12-10" {
		t.Fatalf("unexpected meetings: %+v", meetings)
	}
	source, _ := html.Parse(strings.NewReader(`<section class="carreras"><div>
	<h2 class="carrera-cabecera-titulo"><span class="carrera-cabecera-numero">4º Carrera</span><span class="carrera-cabecera-hora">15:40</span></h2>
	<div class="carrera-cabecera-premio-nombre">Latency</div><a class="btn-video" data-video="https://www.youtube.com/embed/aiuxzvCBuwM"></a>
	<span class="carrera-distancia-grupo">Distancia: 800 mts</span><span class="carrera-distancia-tiempo">0'47"19/100</span>
	</div><table class="table-striped data"><tr><th>P</th><th>O</th><th>Ejemplar</th><th>S</th><th>P</th><th>E</th><th>Kg</th><th>H</th><th>Jockey</th><th>Kg</th><th>Entrenador</th><th>Caballeriza</th><th>Cpos</th><th>Acum.</th><th>Pago</th></tr>
	<tr><td>1</td><td>2</td><td><a href="/ejemplares/perfil/123/ejemplo">Ejemplo</a></td><td>M</td><td>Z</td><td>5</td><td>480</td><td>AA</td><td>Jockey</td><td>57</td><td>Entrenador</td><td><a>Caballeriza</a></td><td></td><td></td><td>2.50</td></tr>
	</table></section>`))
	races := registryRaces(source, meetings[0])
	if len(races) != 1 || len(races[0].Entries) != 1 {
		t.Fatalf("unexpected races: %+v", races)
	}
	r, h := races[0], races[0].Entries[0]
	if r.Status != "RESULTADO_OFICIAL" || r.Distance != 800 || r.Time != "00:47:19" || r.ReplayID != "aiuxzvCBuwM" ||
		h.RegistryID != "123" || h.Position != 1 || h.Odds != "2.50" || h.Weight != "57" {
		t.Fatalf("unexpected result: %+v", r)
	}
}

func TestRegistrySupplementPreservesPrimaryIdentity(t *testing.T) {
	primary := Race{ID: "lp:2026-12-08:1", Track: "La Plata", Name: "SELL SIDE", Distance: 1500, Status: "PROGRAMA",
		Entries: []Entry{{HorseID: "lp:TEST", Horse: "TEST"}}}
	secondary := Race{ID: primary.ID, Track: "La Plata", Name: "Sell Side (2023)", Distance: 1500,
		URL: registryHost + "/reuniones/detalle/99/demo#r1", Status: "RESULTADO_OFICIAL",
		Entries: []Entry{{HorseID: "sb:123", Horse: "Test", RegistryID: "123", Position: 1}}}
	mismatch := secondary
	mismatch.Distance = 1700
	mergeRegistryPlata(&primary, mismatch)
	if primary.SupplementURL != "" {
		t.Fatal("attached a race with the wrong distance")
	}
	mergeRegistryPlata(&primary, secondary)
	h := primary.Entries[0]
	if primary.Status != "RESULTADO_OFICIAL" || primary.ResultURL != secondary.URL || h.HorseID != "lp:TEST" || h.RegistryID != "123" || h.Position != 1 {
		t.Fatalf("unexpected merge: %+v", primary)
	}
	secondary.Entries[0].Position = 5
	mergeRegistryPlata(&primary, secondary)
	if primary.Entries[0].Position != 1 {
		t.Fatal("overwrote an existing official position")
	}
}
