//go:build !android && !preview

package main

import (
	"bytes"
	"encoding/json"
	"flag"
	"fmt"
	"log"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"time"

	"github.com/gofrs/flock"
)

func writeLocal(name string, content []byte) error {
	tmp, err := os.CreateTemp(filepath.Dir(name), ".turf-")
	if err != nil {
		return err
	}
	defer os.Remove(tmp.Name())
	_, writeErr := tmp.Write(content)
	closeErr := tmp.Close()
	if writeErr != nil {
		return writeErr
	}
	if closeErr != nil {
		return closeErr
	}
	return os.Rename(tmp.Name(), name)
}

func publish(s store, filename string, previous []byte) ([]byte, error) {
	value, err := s.snapshot()
	if err != nil {
		return previous, err
	}
	b, err := json.Marshal(value)
	if err != nil {
		return previous, err
	}
	if bytes.Equal(previous, b) {
		return previous, nil
	}
	script := append([]byte("window.turfReadSnapshot("), b...)
	script = append(script, ");\n"...)
	if err = writeLocal(filename, script); err != nil {
		return previous, err
	}
	return b, nil
}

func openLocal(path string) error {
	slash := filepath.ToSlash(path)
	if !strings.HasPrefix(slash, "/") {
		slash = "/" + slash
	}
	link := (&url.URL{Scheme: "file", Path: slash}).String()
	switch runtime.GOOS {
	case "windows":
		return exec.Command("rundll32", "url.dll,FileProtocolHandler", link).Start()
	case "darwin":
		return exec.Command("open", path).Start()
	default:
		return exec.Command("xdg-open", path).Start()
	}
}

func runDesktop() error {
	dir := flag.String("data", "", "Carpeta de datos")
	noBrowser := flag.Bool("no-browser", false, "No abrir navegador")
	once := flag.Bool("sync-only", false, "Sincronizar una vez")
	flag.Parse()
	if *dir == "" {
		parent, err := os.UserConfigDir()
		if err != nil {
			return err
		}
		*dir = filepath.Join(parent, "Turf Piepoli")
	}
	root, err := filepath.Abs(*dir)
	if err != nil {
		return err
	}
	ui := filepath.Join(root, "interfaz")
	index := filepath.Join(ui, "index.html")
	if err = os.MkdirAll(ui, 0700); err != nil {
		return err
	}
	lock := flock.New(filepath.Join(root, "app.lock"))
	grabbed, err := lock.TryLock()
	if err != nil {
		return err
	}
	if !grabbed {
		if !*noBrowser && !*once {
			return openLocal(index)
		}
		return fmt.Errorf("Turf Piepoli ya está abierto")
	}
	defer lock.Close()
	s, err := openStore(root)
	if err != nil {
		return err
	}
	defer s.db.Close()
	files, err := assets.ReadDir("ui")
	if err != nil {
		return err
	}
	for _, file := range files {
		name := file.Name()
		b, e := assets.ReadFile("ui/" + name)
		if e != nil {
			return e
		}
		if e = writeLocal(filepath.Join(ui, name), b); e != nil {
			return e
		}
	}
	filename := filepath.Join(ui, "turf-data.js")
	if *once {
		s.syncAll()
		_, e := publish(s, filename, nil)
		return e
	}
	previous, err := publish(s, filename, nil)
	if err != nil {
		return err
	}
	go s.schedule()
	if !*noBrowser {
		if e := openLocal(index); e != nil {
			log.Print(e)
		}
	}
	log.Printf("Turf Piepoli · %s", index)
	ticker := time.NewTicker(8 * time.Second)
	defer ticker.Stop()
	for range ticker.C {
		previous, err = publish(s, filename, previous)
		if err != nil {
			log.Print(err)
		}
	}
	return nil
}

func main() {
	if err := runDesktop(); err != nil {
		log.Fatal(err)
	}
}
