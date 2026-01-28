package main

import (
	"encoding/json"
	"errors"
	"log"
	"net/http"
	"os"
	"strconv"
	"strings"
	"sync"
	"time"
)

type campaignName struct {
	En string `json:"en"`
	Ar string `json:"ar"`
}

type Campaign struct {
	ID        string       `json:"id"`
	Type      string       `json:"type"`
	Target    int64        `json:"target"`
	Raised    int64        `json:"raised"`
	Currency  string       `json:"currency"`
	Name      campaignName `json:"name"`
	UpdatedAt time.Time    `json:"updatedAt"`
}

type campaignStore struct {
	mu        sync.RWMutex
	campaigns map[string]*Campaign
}

func newCampaignStore() *campaignStore {
	now := time.Now()
	return &campaignStore{
		campaigns: map[string]*Campaign{
			"food-001": {
				ID:       "food-001",
				Type:     "food",
				Target:   250000,
				Raised:   183500,
				Currency: "EGP",
				Name: campaignName{
					En: "Meals for Every Home",
					Ar: "وجبة لكل بيت",
				},
				UpdatedAt: now,
			},
			"medical-002": {
				ID:       "medical-002",
				Type:     "medical",
				Target:   400000,
				Raised:   276300,
				Currency: "EGP",
				Name: campaignName{
					En: "Critical Care Fund",
					Ar: "صندوق الرعاية الحرجة",
				},
				UpdatedAt: now,
			},
			"education-003": {
				ID:       "education-003",
				Type:     "education",
				Target:   150000,
				Raised:   82450,
				Currency: "EGP",
				Name: campaignName{
					En: "Books & Bright Futures",
					Ar: "كتب ومستقبل مشرق",
				},
				UpdatedAt: now,
			},
			"shelter-004": {
				ID:       "shelter-004",
				Type:     "shelter",
				Target:   300000,
				Raised:   193800,
				Currency: "EGP",
				Name: campaignName{
					En: "Warm Nights Initiative",
					Ar: "مبادرة الليالي الدافئة",
				},
				UpdatedAt: now,
			},
		},
	}
}

func (s *campaignStore) list() []Campaign {
	s.mu.RLock()
	defer s.mu.RUnlock()

	list := make([]Campaign, 0, len(s.campaigns))
	for _, item := range s.campaigns {
		list = append(list, *item)
	}
	return list
}

func (s *campaignStore) increment(id string, delta int64) (Campaign, error) {
	if delta <= 0 {
		return Campaign{}, errors.New("amount must be greater than zero")
	}

	s.mu.Lock()
	defer s.mu.Unlock()

	item, ok := s.campaigns[id]
	if !ok {
		return Campaign{}, errors.New("campaign not found")
	}

	item.Raised += delta
	item.UpdatedAt = time.Now()
	return *item, nil
}

func (s *campaignStore) setAmount(id string, amount int64) (Campaign, error) {
	if amount < 0 {
		return Campaign{}, errors.New("amount must be zero or greater")
	}

	s.mu.Lock()
	defer s.mu.Unlock()

	item, ok := s.campaigns[id]
	if !ok {
		return Campaign{}, errors.New("campaign not found")
	}

	item.Raised = amount
	item.UpdatedAt = time.Now()
	return *item, nil
}

type broker struct {
	mu      sync.Mutex
	clients map[chan []byte]struct{}
}

func newBroker() *broker {
	return &broker{clients: make(map[chan []byte]struct{})}
}

func (b *broker) add(ch chan []byte) {
	b.mu.Lock()
	b.clients[ch] = struct{}{}
	b.mu.Unlock()
}

func (b *broker) remove(ch chan []byte) {
	b.mu.Lock()
	delete(b.clients, ch)
	b.mu.Unlock()
}

func (b *broker) broadcast(payload []byte) {
	b.mu.Lock()
	for ch := range b.clients {
		select {
		case ch <- payload:
		default:
		}
	}
	b.mu.Unlock()
}

type amountPayload struct {
	Amount int64 `json:"amount"`
}

type apiResponse struct {
	Data  any   `json:"data,omitempty"`
	Error string `json:"error,omitempty"`
}

type app struct {
	store   *campaignStore
	updates *broker
	mux     *http.ServeMux
}

func newApp() *app {
	store := newCampaignStore()
	updates := newBroker()
	mux := http.NewServeMux()

	application := &app{
		store:   store,
		updates: updates,
		mux:     mux,
	}

	application.routes()
	return application
}

func (a *app) routes() {
	a.mux.HandleFunc("/api/campaigns", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet {
			respondError(w, http.StatusMethodNotAllowed, "method not allowed")
			return
		}
		respondJSON(w, http.StatusOK, apiResponse{Data: a.store.list()})
	})

	a.mux.HandleFunc("/api/campaigns/", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			respondError(w, http.StatusMethodNotAllowed, "method not allowed")
			return
		}

		path := strings.TrimPrefix(r.URL.Path, "/api/campaigns/")
		parts := strings.Split(strings.Trim(path, "/"), "/")
		if len(parts) < 2 {
			respondError(w, http.StatusNotFound, "invalid campaign path")
			return
		}

		id := parts[0]
		action := parts[1]

		payload := amountPayload{}
		if err := json.NewDecoder(r.Body).Decode(&payload); err != nil {
			respondError(w, http.StatusBadRequest, "invalid JSON body")
			return
		}

		var (
			updated Campaign
			err     error
		)

		switch action {
		case "increment":
			updated, err = a.store.increment(id, payload.Amount)
		case "set":
			updated, err = a.store.setAmount(id, payload.Amount)
		default:
			respondError(w, http.StatusNotFound, "unknown action")
			return
		}

		if err != nil {
			respondError(w, http.StatusBadRequest, err.Error())
			return
		}

		broadcastCampaigns(a.store, a.updates)
		respondJSON(w, http.StatusOK, apiResponse{Data: updated})
	})

	a.mux.HandleFunc("/api/stream", func(w http.ResponseWriter, r *http.Request) {
		flusher, ok := w.(http.Flusher)
		if !ok {
			respondError(w, http.StatusInternalServerError, "streaming unsupported")
			return
		}

		w.Header().Set("Content-Type", "text/event-stream")
		w.Header().Set("Cache-Control", "no-cache")
		w.Header().Set("Connection", "keep-alive")
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte(": connected\n\n"))
		flusher.Flush()

		clientChan := make(chan []byte, 8)
		a.updates.add(clientChan)
		defer a.updates.remove(clientChan)

		ctx := r.Context()
		keepAlive := time.NewTicker(25 * time.Second)
		defer keepAlive.Stop()

		for {
			select {
			case <-ctx.Done():
				return
			case <-keepAlive.C:
				_, _ = w.Write([]byte(": keep-alive\n\n"))
				flusher.Flush()
			case payload := <-clientChan:
				_, _ = w.Write([]byte("data: "))
				_, _ = w.Write(payload)
				_, _ = w.Write([]byte("\n\n"))
				flusher.Flush()
			}
		}
	})

	a.mux.Handle("/", http.FileServer(http.Dir("web")))
}

func main() {
	app := newApp()

	addr := ":8080"
	if port := strings.TrimSpace(os.Getenv("PORT")); port != "" {
		if _, err := strconv.Atoi(port); err == nil {
			addr = ":" + port
		}
	}

	log.Printf("charity campaigns server listening on %s", addr)
	if err := http.ListenAndServe(addr, app.mux); err != nil {
		log.Fatal(err)
	}
}

func broadcastCampaigns(store *campaignStore, updates *broker) {
	payload, err := json.Marshal(map[string]any{
		"type":    "campaigns",
		"payload": store.list(),
	})
	if err != nil {
		return
	}
	updates.broadcast(payload)
}

func respondJSON(w http.ResponseWriter, status int, payload apiResponse) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(payload)
}

func respondError(w http.ResponseWriter, status int, message string) {
	respondJSON(w, status, apiResponse{Error: message})
}
