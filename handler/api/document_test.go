package api

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/labstack/echo/v4"
)

func TestCreateDocumentRejectsMalformedEncryptedPayload(t *testing.T) {
	e := echo.New()
	req := httptest.NewRequest(http.MethodPost, "/api/document",
		strings.NewReader(`{"content":"plain text","encrypted":true}`))
	req.Header.Set(echo.HeaderContentType, echo.MIMEApplicationJSON)
	rec := httptest.NewRecorder()

	if err := CreateDocument(e.NewContext(req, rec)); err != nil {
		t.Fatalf("handler error: %v", err)
	}
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("want 400, got %d (%s)", rec.Code, rec.Body.String())
	}
	if !strings.Contains(rec.Body.String(), "invalid encrypted payload") {
		t.Fatalf("unexpected body: %s", rec.Body.String())
	}
}

func TestCreateDocumentRejectsPasswordField(t *testing.T) {
	e := echo.New()
	req := httptest.NewRequest(http.MethodPost, "/api/document",
		strings.NewReader(`{"content":"plain text","password":"secret123"}`))
	req.Header.Set(echo.HeaderContentType, echo.MIMEApplicationJSON)
	rec := httptest.NewRecorder()

	if err := CreateDocument(e.NewContext(req, rec)); err != nil {
		t.Fatalf("handler error: %v", err)
	}
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("want 400, got %d (%s)", rec.Code, rec.Body.String())
	}
	if !strings.Contains(rec.Body.String(), "password is not supported by the API") {
		t.Fatalf("unexpected body: %s", rec.Body.String())
	}
}
