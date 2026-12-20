package main

import (
	"encoding/json"
	"errors"
	"github.com/jackc/pgx/v5"
	"net/http"
	"net/mail"
	"strings"
	"time"
)

type notificationSettings struct {
	Primary  string          `json:"primaryEmail"`
	Backup   string          `json:"backupEmail"`
	Alerts   map[string]bool `json:"alerts"`
	Digest   string          `json:"digest"`
	Quiet    bool            `json:"quiet"`
	Timezone string          `json:"timezone"`
}
type billingDetails struct {
	Email   string `json:"email"`
	Entity  string `json:"entity"`
	Country string `json:"country"`
}
type paymentSetup struct {
	Method         string `json:"method"`
	Business       bool   `json:"business"`
	Organization   string `json:"organization"`
	Region         string `json:"region"`
	Address        string `json:"address"`
	TaxType        string `json:"taxType"`
	TaxNumber      string `json:"taxNumber"`
	Default        bool   `json:"default"`
	PrimaryAddress bool   `json:"primaryAddress"`
}

func validEmail(v string) bool {
	if v == "" {
		return true
	}
	a, e := mail.ParseAddress(v)
	return e == nil && a.Address == v && len(v) <= 254
}
func (s *server) accountData(w http.ResponseWriter, r *http.Request, user string) bool {
	ctx := r.Context()
	path := r.URL.Path
	if path == "/api/account/notifications" {
		if r.Method == "GET" {
			var data json.RawMessage
			e := s.db.QueryRow(ctx, "SELECT settings FROM pollybase_notification_settings WHERE user_id=$1", user).Scan(&data)
			if errors.Is(e, pgx.ErrNoRows) {
				var email string
				if s.db.QueryRow(ctx, "SELECT email FROM pollybase_users WHERE id=$1", user).Scan(&email) != nil {
					fail(w, 503, "Could not load settings.")
					return true
				}
				data, _ = json.Marshal(notificationSettings{Primary: email, Alerts: map[string]bool{"failoverEmail": true, "failoverInApp": true, "securityEmail": true, "securityInApp": true, "migrationEmail": false, "migrationInApp": true, "billingEmail": true, "billingInApp": true}, Digest: "Weekly on Monday", Timezone: "UTC"})
			} else if e != nil {
				fail(w, 503, "Could not load notifications.")
				return true
			}
			respond(w, 200, data)
			return true
		}
		if r.Method == "PUT" {
			var v notificationSettings
			if !decode(w, r, &v) {
				return true
			}
			_, timezoneError := time.LoadLocation(v.Timezone)
			if timezoneError != nil || !validEmail(v.Primary) || !validEmail(v.Backup) || !allowed(v.Digest, "Weekly on Monday", "Daily at 08:00 UTC", "Off") || len(v.Timezone) > 100 || len(v.Alerts) != 8 {
				fail(w, 400, "Invalid notification settings.")
				return true
			}
			for key := range v.Alerts {
				if !allowed(key, "failoverEmail", "failoverInApp", "securityEmail", "securityInApp", "migrationEmail", "migrationInApp", "billingEmail", "billingInApp") {
					fail(w, 400, "Invalid alert category.")
					return true
				}
			}
			data, _ := json.Marshal(v)
			if _, e := s.db.Exec(ctx, "INSERT INTO pollybase_notification_settings(user_id,settings) VALUES($1,$2) ON CONFLICT(user_id) DO UPDATE SET settings=$2,updated_at=now()", user, data); e != nil {
				fail(w, 503, "Could not save notifications.")
			} else {
				respond(w, 200, map[string]bool{"saved": true})
			}
			return true
		}
	}
	if path == "/api/account/billing" && r.Method == "GET" {
		if _, e := s.db.Exec(ctx, "INSERT INTO pollybase_subscriptions(user_id) VALUES($1) ON CONFLICT DO NOTHING", user); e != nil {
			fail(w, 503, "Could not load subscription.")
			return true
		}
		var details, subscription json.RawMessage
		details = []byte(`{}`)
		if e := s.db.QueryRow(ctx, "SELECT details FROM pollybase_billing_profiles WHERE user_id=$1", user).Scan(&details); e != nil && !errors.Is(e, pgx.ErrNoRows) {
			fail(w, 503, "Could not load billing profile.")
			return true
		}
		if e := s.db.QueryRow(ctx, "SELECT jsonb_build_object('plan',plan,'status',status,'monthlyCents',monthly_cents,'databaseLimit',database_limit,'topologyLimit',topology_limit,'seatLimit',seat_limit) FROM pollybase_subscriptions WHERE user_id=$1", user).Scan(&subscription); e != nil {
			fail(w, 503, "Could not load subscription.")
			return true
		}
		var invoices, methods json.RawMessage
		if e := s.db.QueryRow(ctx, "SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'number',invoice_number,'date',issued_at,'amountCents',amount_cents,'currency',currency,'status',status) ORDER BY issued_at DESC),'[]') FROM pollybase_invoices WHERE user_id=$1", user).Scan(&invoices); e != nil {
			fail(w, 503, "Could not load invoices.")
			return true
		}
		if e := s.db.QueryRow(ctx, "SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'label',display_label,'default',is_default) ORDER BY is_default DESC,created_at DESC),'[]') FROM pollybase_payment_methods WHERE user_id=$1", user).Scan(&methods); e != nil {
			fail(w, 503, "Could not load payment methods.")
			return true
		}
		var databases, topologies, seats int
		if e := s.db.QueryRow(ctx, "SELECT count(*) FROM pollybase_clusters WHERE user_id=$1", user).Scan(&topologies); e != nil {
			fail(w, 503, "Could not load usage.")
			return true
		}
		if e := s.db.QueryRow(ctx, "SELECT (SELECT count(*) FROM pollybase_database_connections WHERE user_id=$1),seats_used FROM pollybase_subscriptions WHERE user_id=$1", user).Scan(&databases, &seats); e != nil {
			fail(w, 503, "Could not load usage.")
			return true
		}
		var setup json.RawMessage
		setup = []byte(`{}`)
		if e := s.db.QueryRow(ctx, "SELECT business_details FROM pollybase_payment_setups WHERE user_id=$1", user).Scan(&setup); e != nil && !errors.Is(e, pgx.ErrNoRows) {
			fail(w, 503, "Could not load payment setup.")
			return true
		}
		respond(w, 200, map[string]any{"details": details, "subscription": subscription, "invoices": invoices, "methods": methods, "setup": setup, "usage": map[string]int{"databases": databases, "topologies": topologies, "seats": seats}})
		return true
	}
	if path == "/api/account/billing" && r.Method == "PUT" {
		var v billingDetails
		if !decode(w, r, &v) {
			return true
		}
		if !validEmail(v.Email) || len(v.Entity) > 200 || len(v.Country) > 100 || strings.TrimSpace(v.Country) == "" {
			fail(w, 400, "Invalid billing details.")
			return true
		}
		data, _ := json.Marshal(v)
		if _, e := s.db.Exec(ctx, "INSERT INTO pollybase_billing_profiles(user_id,details) VALUES($1,$2) ON CONFLICT(user_id) DO UPDATE SET details=$2,updated_at=now()", user, data); e != nil {
			fail(w, 503, "Could not save billing details.")
		} else {
			respond(w, 200, map[string]bool{"saved": true})
		}
		return true
	}
	if path == "/api/account/billing/payment-setup" && r.Method == "POST" {
		var v paymentSetup
		if !decode(w, r, &v) {
			return true
		}
		if !allowed(v.Method, "card", "paypal", "gcash", "gpay") || len(v.Organization) > 200 || len(v.Region) > 100 || len(v.Address) > 500 || len(v.TaxType) > 100 || len(v.TaxNumber) > 100 {
			fail(w, 400, "Invalid payment setup details.")
			return true
		}
		data, _ := json.Marshal(v)
		if _, e := s.db.Exec(ctx, "INSERT INTO pollybase_payment_setups(user_id,method_type,business_details) VALUES($1,$2,$3) ON CONFLICT(user_id) DO UPDATE SET method_type=$2,business_details=$3,updated_at=now()", user, v.Method, data); e != nil {
			fail(w, 503, "Could not save billing setup.")
		} else {
			fail(w, 409, "Billing details saved. A payment provider must be configured before a payment method can be authorized. No card or wallet has been added.")
		}
		return true
	}
	return false
}
