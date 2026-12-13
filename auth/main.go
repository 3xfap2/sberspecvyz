package main

import (
	"bufio"
	"crypto/pbkdf2"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"strings"
	"time"
	"unicode/utf8"
)

const sessionLifetime = 7 * 24 * time.Hour

type account struct {
	Login string
	Salt  []byte
	Hash  []byte
}

type session struct {
	Login   string
	Expires time.Time
}

type dailyUsage struct {
	Day      string
	Total    int
	Accounts map[string]int
}

type state struct {
	Accounts map[string]account
	Sessions map[string]session
	Usage    dailyUsage
}

type request struct {
	ID       int
	Action   string
	Login    string
	Password string
	Token    string
	Address  string
	Reserved bool
}

type result struct {
	ID     int    `json:"id"`
	Status int    `json:"status"`
	Login  string `json:"login,omitempty"`
	Token  string `json:"token,omitempty"`
}

type worker struct {
	path       string
	state      state
	minute     int64
	logins     map[string]int
	totalLogin int
}

func load(path string) (*worker, error) {
	s := state{Accounts: make(map[string]account), Sessions: make(map[string]session)}
	data, err := os.ReadFile(path)
	switch {
	case errors.Is(err, fs.ErrNotExist):
	case err != nil:
		return nil, err
	default:
		if err = json.Unmarshal(data, &s); err != nil || s.Accounts == nil || s.Sessions == nil {
			return nil, errors.New("invalid account store")
		}
	}
	return &worker{path: path, state: s}, nil
}

func save(path string, s state) error {
	f, err := os.CreateTemp(filepath.Dir(path), ".igrolab-auth-*")
	if err != nil {
		return err
	}
	defer os.Remove(f.Name())
	err = json.NewEncoder(f).Encode(s)
	if err == nil {
		err = f.Sync()
	}
	closeErr := f.Close()
	if err != nil {
		return err
	}
	if closeErr != nil {
		return closeErr
	}
	return os.Rename(f.Name(), path)
}

func passwordHash(password string, salt []byte) ([]byte, error) {
	return pbkdf2.Key(sha256.New, password, salt, 600_000, 32)
}

func tokenKey(token string) string {
	if len(token) != 64 {
		return ""
	}
	sum := sha256.Sum256([]byte(token))
	return hex.EncodeToString(sum[:])
}

func (w *worker) allowLogin(address string, now time.Time) bool {
	minute := now.Unix() / 60
	if minute != w.minute {
		w.minute, w.logins, w.totalLogin = minute, make(map[string]int), 0
	}
	if w.logins[address] >= 12 || w.totalLogin >= 48 {
		return false
	}
	w.logins[address]++
	w.totalLogin++
	return true
}

func (w *worker) handle(req request, now time.Time) (res result) {
	res.ID = req.ID
	sessionID := tokenKey(req.Token)
	current := w.state.Sessions[sessionID]
	switch req.Action {
	case "session":
		res.Status = 200
		if current.Expires.After(now) {
			res.Login = current.Login
		}
		return
	case "logout":
		res.Status = 200
		if current.Login != "" {
			delete(w.state.Sessions, sessionID)
			if save(w.path, w.state) != nil {
				w.state.Sessions[sessionID] = current
				res.Status = 503
			}
		}
		return
	case "reserve":
		if !current.Expires.After(now) {
			res.Status = 401
			return
		}
		day := now.UTC().Format(time.DateOnly)
		previous := w.state.Usage
		if previous.Day != day {
			w.state.Usage = dailyUsage{Day: day, Accounts: make(map[string]int)}
		}
		usage := &w.state.Usage
		if usage.Total >= 100 || usage.Accounts[current.Login] >= 10 {
			res.Status = 429
			return
		}
		usage.Accounts[current.Login]++
		usage.Total++
		if save(w.path, w.state) != nil {
			usage.Accounts[current.Login]--
			w.state.Usage = previous
			res.Status = 503
			return
		}
		res.Status = 200
		return
	case "register", "login":
	default:
		res.Status = 400
		return
	}

	if !w.allowLogin(req.Address, now) {
		res.Status = 429
		return
	}
	loginKey := strings.ToLower(req.Login)
	if len(loginKey) == 0 || len(req.Password) > 512 || utf8.RuneCountInString(req.Password) < 8 {
		res.Status = 422
		return
	}
	entry, found := w.state.Accounts[loginKey]
	if req.Action == "register" {
		if found || req.Reserved {
			res.Status = 409
			return
		}
		entry.Login, entry.Salt = req.Login, make([]byte, 16)
		rand.Read(entry.Salt)
	} else if !found {
		entry.Salt = make([]byte, 16)
	}
	hash, err := passwordHash(req.Password, entry.Salt)
	if err != nil {
		res.Status = 503
		return
	}
	if req.Action == "login" && (!found || subtle.ConstantTimeCompare(hash, entry.Hash) != 1) {
		res.Status = 401
		return
	}
	raw := make([]byte, 32)
	rand.Read(raw)
	token := hex.EncodeToString(raw)
	newID := tokenKey(token)
	for id, item := range w.state.Sessions {
		if !item.Expires.After(now) {
			delete(w.state.Sessions, id)
		}
	}
	delete(w.state.Sessions, sessionID)
	w.state.Sessions[newID] = session{Login: entry.Login, Expires: now.Add(sessionLifetime)}
	if req.Action == "register" {
		entry.Hash = hash
		w.state.Accounts[loginKey] = entry
	}
	if err := save(w.path, w.state); err != nil {
		if req.Action == "register" {
			delete(w.state.Accounts, loginKey)
		}
		delete(w.state.Sessions, newID)
		if current.Expires.After(now) {
			w.state.Sessions[sessionID] = current
		}
		res.Status = 503
		return
	}
	res.Status, res.Login, res.Token = 200, entry.Login, token
	return
}

func main() {
	if len(os.Args) != 2 {
		fmt.Fprintln(os.Stderr, "usage: auth-service <account-store-path>")
		os.Exit(1)
	}
	w, err := load(os.Args[1])
	if err != nil {
		fmt.Fprintln(os.Stderr, "unable to load account store")
		os.Exit(1)
	}
	input, output := bufio.NewScanner(os.Stdin), json.NewEncoder(os.Stdout)
	for input.Scan() {
		var req request
		if json.Unmarshal(input.Bytes(), &req) != nil {
			fmt.Fprintln(os.Stderr, "unable to read request")
			os.Exit(1)
		}
		if output.Encode(w.handle(req, time.Now())) != nil {
			os.Exit(1)
		}
	}
	if input.Err() != nil {
		os.Exit(1)
	}
}
