//go:build preview

package main

import (
	"encoding/json"
	"flag"
	"io/fs"
	"log"
	"net"
	"net/http"
	"time"
)

func runPreview() error {
	bind := flag.String("bind", "0.0.0.0:3000", "Dirección de vista previa")
	dataDir := flag.String("data", "./preview-data", "Carpeta de datos")
	downloads := flag.String("downloads", "", "Carpeta de descargas")
	flag.Parse()
	listener, err := net.Listen("tcp", *bind)
	if err != nil {
		return err
	}
	defer listener.Close()
	s, err := openStore(*dataDir)
	if err != nil {
		return err
	}
	defer s.db.Close()
	mux := http.NewServeMux()
	mux.HandleFunc("GET /health", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("X-Turf-Piepoli", "1")
		w.Write([]byte("Turf Piepoli"))
	})
	mux.HandleFunc("GET /api/data", func(w http.ResponseWriter, r *http.Request) {
		data, e := s.snapshot()
		if e != nil {
			log.Print(e)
			http.Error(w, "No se pudo leer la base local", 500)
			return
		}
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		w.Header().Set("Cache-Control", "no-store")
		if e = json.NewEncoder(w).Encode(data); e != nil {
			log.Print(e)
		}
	})
	if *downloads != "" {
		mux.Handle("/descargas/", http.StripPrefix("/descargas/", http.FileServer(http.Dir(*downloads))))
	}
	ui, _ := fs.Sub(assets, "ui")
	mux.Handle("/", http.FileServer(http.FS(ui)))
	go s.schedule()
	log.Printf("Turf Piepoli · %s", listener.Addr())
	server := http.Server{Handler: mux, ReadHeaderTimeout: 5 * time.Second}
	return server.Serve(listener)
}

func main() {
	if err := runPreview(); err != nil {
		log.Fatal(err)
	}
}
