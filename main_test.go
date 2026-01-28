package main

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

type apiResponseData[T any] struct {
	Data  T     `json:"data"`
	Error string `json:"error"`
}

func newTestServer() (*app, *httptest.Server) {
	application := newApp()
	server := httptest.NewServer(application.mux)
	return application, server
}

func TestCampaignStoreIncrement(t *testing.T) {
	store := newCampaignStore()
	store.mu.RLock()
	before := store.campaigns["food-001"].Raised
	store.mu.RUnlock()

	updated, err := store.increment("food-001", 500)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if updated.Raised != before+500 {
		t.Fatalf("expected raised %d, got %d", before+500, updated.Raised)
	}

	if _, err := store.increment("food-001", 0); err == nil {
		t.Fatalf("expected error for zero increment")
	}

	if _, err := store.increment("missing", 100); err == nil {
		t.Fatalf("expected error for missing campaign")
	}
}

func TestCampaignStoreSet(t *testing.T) {
	store := newCampaignStore()

	updated, err := store.setAmount("food-001", 1200)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if updated.Raised != 1200 {
		t.Fatalf("expected raised 1200, got %d", updated.Raised)
	}

	if _, err := store.setAmount("food-001", -1); err == nil {
		t.Fatalf("expected error for negative set")
	}

	if _, err := store.setAmount("missing", 100); err == nil {
		t.Fatalf("expected error for missing campaign")
	}
}

func TestAPICampaignsGet(t *testing.T) {
	_, server := newTestServer()
	defer server.Close()

	resp, err := http.Get(server.URL + "/api/campaigns")
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		t.Fatalf("expected status 200, got %d", resp.StatusCode)
	}

	var payload apiResponseData[[]Campaign]
	if err := json.NewDecoder(resp.Body).Decode(&payload); err != nil {
		t.Fatalf("failed to decode response: %v", err)
	}
	if payload.Error != "" {
		t.Fatalf("unexpected error response: %s", payload.Error)
	}
	if len(payload.Data) == 0 {
		t.Fatalf("expected campaigns in response")
	}
}

func TestAPIIncrement(t *testing.T) {
	application, server := newTestServer()
	defer server.Close()

	application.store.mu.RLock()
	before := application.store.campaigns["food-001"].Raised
	application.store.mu.RUnlock()

	body := bytes.NewBufferString(`{"amount": 2500}`)
	resp, err := http.Post(server.URL+"/api/campaigns/food-001/increment", "application/json", body)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		t.Fatalf("expected status 200, got %d", resp.StatusCode)
	}

	var payload apiResponseData[Campaign]
	if err := json.NewDecoder(resp.Body).Decode(&payload); err != nil {
		t.Fatalf("failed to decode response: %v", err)
	}
	if payload.Data.Raised != before+2500 {
		t.Fatalf("expected raised %d, got %d", before+2500, payload.Data.Raised)
	}
}

func TestAPISet(t *testing.T) {
	_, server := newTestServer()
	defer server.Close()

	body := bytes.NewBufferString(`{"amount": 555}`)
	resp, err := http.Post(server.URL+"/api/campaigns/food-001/set", "application/json", body)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		t.Fatalf("expected status 200, got %d", resp.StatusCode)
	}

	var payload apiResponseData[Campaign]
	if err := json.NewDecoder(resp.Body).Decode(&payload); err != nil {
		t.Fatalf("failed to decode response: %v", err)
	}
	if payload.Data.Raised != 555 {
		t.Fatalf("expected raised 555, got %d", payload.Data.Raised)
	}
}

func TestAPIIncrementBadRequest(t *testing.T) {
	_, server := newTestServer()
	defer server.Close()

	body := bytes.NewBufferString(`{"amount": 0}`)
	resp, err := http.Post(server.URL+"/api/campaigns/food-001/increment", "application/json", body)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusBadRequest {
		t.Fatalf("expected status 400, got %d", resp.StatusCode)
	}
}

func TestAPIMethodNotAllowed(t *testing.T) {
	_, server := newTestServer()
	defer server.Close()

	resp, err := http.Get(server.URL + "/api/campaigns/food-001/increment")
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusMethodNotAllowed {
		t.Fatalf("expected status 405, got %d", resp.StatusCode)
	}
}

func TestAPIInvalidJSON(t *testing.T) {
	_, server := newTestServer()
	defer server.Close()

	body := bytes.NewBufferString(`{not valid}`)
	resp, err := http.Post(server.URL+"/api/campaigns/food-001/increment", "application/json", body)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusBadRequest {
		t.Fatalf("expected status 400, got %d", resp.StatusCode)
	}
}

func TestAPIInvalidCampaignPath(t *testing.T) {
	_, server := newTestServer()
	defer server.Close()

	body := bytes.NewBufferString(`{"amount": 100}`)
	resp, err := http.Post(server.URL+"/api/campaigns/food-001", "application/json", body)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusNotFound {
		t.Fatalf("expected status 404, got %d", resp.StatusCode)
	}
}

func TestAPIUnknownAction(t *testing.T) {
	_, server := newTestServer()
	defer server.Close()

	body := bytes.NewBufferString(`{"amount": 100}`)
	resp, err := http.Post(server.URL+"/api/campaigns/food-001/unknown", "application/json", body)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusNotFound {
		t.Fatalf("expected status 404, got %d", resp.StatusCode)
	}
}

func TestStaticAssetsServed(t *testing.T) {
	_, server := newTestServer()
	defer server.Close()

	resp, err := http.Get(server.URL + "/")
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	body, err := io.ReadAll(resp.Body)
	resp.Body.Close()
	if err != nil {
		t.Fatalf("failed to read body: %v", err)
	}
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("expected status 200, got %d", resp.StatusCode)
	}
	if !strings.Contains(string(body), "id=\"root\"") {
		t.Fatalf("expected root element in index response")
	}

	for _, path := range []string{"/styles.css", "/app.js", "/logic.js", "/assets/hungerstation-logo.svg"} {
		assetResp, err := http.Get(server.URL + path)
		if err != nil {
			t.Fatalf("unexpected error fetching %s: %v", path, err)
		}
		assetBody, err := io.ReadAll(assetResp.Body)
		assetResp.Body.Close()
		if err != nil {
			t.Fatalf("failed to read %s: %v", path, err)
		}
		if assetResp.StatusCode != http.StatusOK {
			t.Fatalf("expected status 200 for %s, got %d", path, assetResp.StatusCode)
		}
		if len(assetBody) == 0 {
			t.Fatalf("expected body for %s", path)
		}
	}
}

func TestAPIStreamBroadcast(t *testing.T) {
	_, server := newTestServer()
	defer server.Close()

	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()

	req, err := http.NewRequestWithContext(ctx, http.MethodGet, server.URL+"/api/stream", nil)
	if err != nil {
		t.Fatalf("failed to create request: %v", err)
	}

	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatalf("failed to connect stream: %v", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		t.Fatalf("expected status 200, got %d", resp.StatusCode)
	}

	payloadCh := make(chan []byte, 1)
	errCh := make(chan error, 2)
	reader := bufio.NewReader(resp.Body)

	go func() {
		for {
			line, err := reader.ReadString('\n')
			if err != nil {
				errCh <- err
				return
			}
			if strings.HasPrefix(line, "data: ") {
				payload := strings.TrimSpace(strings.TrimPrefix(line, "data: "))
				payloadCh <- []byte(payload)
				return
			}
		}
	}()

	go func() {
		// Ensure the SSE client is registered before broadcasting.
		time.Sleep(80 * time.Millisecond)
		body := bytes.NewBufferString(`{"amount": 1234}`)
		resp, err := http.Post(server.URL+"/api/campaigns/food-001/increment", "application/json", body)
		if err != nil {
			errCh <- err
			return
		}
		resp.Body.Close()
		if resp.StatusCode != http.StatusOK {
			errCh <- errors.New("unexpected status from increment request")
		}
	}()

	select {
	case payload := <-payloadCh:
		var message struct {
			Type    string     `json:"type"`
			Payload []Campaign `json:"payload"`
		}
		if err := json.Unmarshal(payload, &message); err != nil {
			t.Fatalf("failed to parse stream payload: %v", err)
		}
		if message.Type != "campaigns" {
			t.Fatalf("expected message type campaigns, got %s", message.Type)
		}
		if len(message.Payload) == 0 {
			t.Fatalf("expected campaigns payload")
		}
	case err := <-errCh:
		t.Fatalf("stream error: %v", err)
	case <-ctx.Done():
		t.Fatalf("timed out waiting for stream payload")
	}
}
