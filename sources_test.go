package main

import "testing"

func TestReplayID(t *testing.T) {
	valid := map[string]string{
		"d5wuVukwU24": "d5wuVukwU24",
		"https://www.youtube.com/embed/aiuxzvCBuwM/?autoplay=true": "aiuxzvCBuwM",
		"https://youtu.be/KSLEH5utnAg":                             "KSLEH5utnAg",
		"https://www.youtube.com/watch?v=l_jfey3pzwI":              "l_jfey3pzwI",
		"https://www.youtube.com/channel/UCBQnpH3GKOKRGg4O8PpqQSw": "",
		"https://youtube.com.example.com/watch?v=l_jfey3pzwI":      "",
		"https://other.example@youtube.com/watch?v=l_jfey3pzwI":    "",
		"https://www.youtube.com/results?search_query=test":        "",
	}
	for source, want := range valid {
		if got := replayID(source); got != want {
			t.Errorf("replayID(%q) = %q; want %q", source, got, want)
		}
	}
}

func TestSyncRetainsReplayAndOfficialResult(t *testing.T) {
	s, err := openStore(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	defer s.db.Close()
	r := Race{ID: "si:2026-12-06:1", Date: "2026-12-06", Name: "Premio", URL: "https://hipodromosanisidro.com", Track: "San Isidro", Number: 1, Status: "RESULTADO_OFICIAL", ReplayID: "d5wuVukwU24",
		Entries: []Entry{{HorseID: "horse", Horse: "Caballo", Position: 1}}}
	if err = s.save(r); err != nil {
		t.Fatal(err)
	}

	r.ReplayID, r.Name = "", "Premio actualizado"
	if err = s.save(r); err != nil {
		t.Fatal(err)
	}
	r.Status, r.Entries = "PROGRAMA", nil
	if err = s.save(r); err != nil {
		t.Fatal(err)
	}
	data, err := s.snapshot()
	if err != nil {
		t.Fatal(err)
	}
	result := data.Races[0]
	if result.ReplayID != "d5wuVukwU24" || result.Name != "Premio actualizado" || result.Status != "RESULTADO_OFICIAL" || len(result.Entries) != 1 || result.Entries[0].Position != 1 {
		t.Fatalf("unexpected result: %+v", result)
	}
}
