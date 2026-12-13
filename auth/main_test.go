package main

import (
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestSessionPersistsAndExpires(t *testing.T) {
	path := filepath.Join(t.TempDir(), "accounts.json")
	w, err := load(path)
	if err != nil {
		t.Fatal(err)
	}
	now := time.Now()
	req := request{Action: "register", Login: "Игрок", Password: "Тест1234"}
	registered := w.handle(req, now)
	if registered.Status != 200 {
		t.Fatalf("register status = %d", registered.Status)
	}
	data, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(string(data), req.Password) || strings.Contains(string(data), registered.Token) {
		t.Fatal("account store contains a raw password or session token")
	}
	w, err = load(path)
	if err != nil {
		t.Fatal(err)
	}
	session := request{Action: "session", Token: registered.Token}
	if got := w.handle(session, now); got.Login != req.Login {
		t.Fatalf("session after restart = %q", got.Login)
	}
	if got := w.handle(session, now.Add(sessionLifetime)); got.Login != "" {
		t.Fatal("expired session accepted")
	}
}

func TestDailyGlobalQuotaPersistsAcrossRestart(t *testing.T) {
	path := filepath.Join(t.TempDir(), "accounts.json")
	w, err := load(path)
	if err != nil {
		t.Fatal(err)
	}
	now := time.Date(2026, 12, 11, 12, 0, 0, 0, time.UTC)
	for i := 0; i < 10; i++ {
		token := fmt.Sprintf("%064x", i+1)
		w.state.Sessions[tokenKey(token)] = session{
			Login: fmt.Sprintf("player%d", i), Expires: now.Add(sessionLifetime),
		}
		for range 10 {
			if got := w.handle(request{Action: "reserve", Token: token}, now); got.Status != 200 {
				t.Fatalf("reservation status = %d", got.Status)
			}
		}
	}
	w, err = load(path)
	if err != nil {
		t.Fatal(err)
	}
	token := fmt.Sprintf("%064x", 11)
	w.state.Sessions[tokenKey(token)] = session{Login: "new-player", Expires: now.Add(sessionLifetime)}
	req := request{Action: "reserve", Token: token}
	if got := w.handle(req, now); got.Status != 429 {
		t.Fatalf("reservation over global limit = %d", got.Status)
	}
	if got := w.handle(req, now.Add(24*time.Hour)); got.Status != 200 {
		t.Fatalf("reservation on next day = %d", got.Status)
	}
}
