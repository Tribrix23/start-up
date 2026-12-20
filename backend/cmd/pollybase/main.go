package main

import (
	"bufio"
	"bytes"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"golang.org/x/term"
	"io"
	"net/http"
	"net/http/cookiejar"
	"net/url"
	"os"
	"regexp"
	"strings"
	"time"
)

func serverURL(raw string) (string, error) {
	u, e := url.Parse(raw)
	if e != nil || u.Host == "" || u.User != nil || u.RawQuery != "" || u.Fragment != "" || (u.Path != "" && u.Path != "/") {
		return "", errors.New("use the website origin, such as https://your-pollybase.example")
	}
	local := u.Hostname() == "localhost" || u.Hostname() == "127.0.0.1" || u.Hostname() == "::1"
	if u.Scheme != "https" && !(u.Scheme == "http" && local) {
		return "", errors.New("remote connections require HTTPS")
	}
	return strings.TrimRight(u.String(), "/"), nil
}

type apiClient struct {
	base string
	http *http.Client
}

func newClient(base string) *apiClient {
	jar, _ := cookiejar.New(nil)
	return &apiClient{base, &http.Client{Jar: jar, Timeout: 30 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}}
}
func (c *apiClient) request(method, path string, body any, out any) error {
	var input io.Reader
	if body != nil {
		data, e := json.Marshal(body)
		if e != nil {
			return e
		}
		input = bytes.NewReader(data)
	}
	r, e := http.NewRequest(method, c.base+path, input)
	if e != nil {
		return e
	}
	r.Header.Set("Origin", c.base)
	r.Header.Set("Content-Type", "application/json")
	response, e := c.http.Do(r)
	if e != nil {
		return errors.New("cannot reach the Pollybase server")
	}
	defer response.Body.Close()
	reader := io.LimitReader(response.Body, 1<<20)
	if response.StatusCode < 200 || response.StatusCode >= 300 {
		var result struct {
			Error string `json:"error"`
		}
		_ = json.NewDecoder(reader).Decode(&result)
		if result.Error != "" {
			return errors.New(result.Error)
		}
		return fmt.Errorf("server returned HTTP %d", response.StatusCode)
	}
	if out != nil {
		return json.NewDecoder(reader).Decode(out)
	}
	return nil
}
func secret(label string) (string, error) {
	fmt.Fprint(os.Stderr, label)
	data, e := term.ReadPassword(int(os.Stdin.Fd()))
	fmt.Fprintln(os.Stderr)
	if e != nil {
		return "", errors.New("password input requires an interactive terminal")
	}
	return string(data), nil
}
func run(args []string) error {
	if len(args) < 2 || args[0] != "connect" {
		return errors.New("usage: pollybase connect https://your-pollybase.example --workspace my-workspace")
	}
	base, e := serverURL(args[1])
	if e != nil {
		return e
	}
	flags := flag.NewFlagSet("connect", flag.ContinueOnError)
	workspace := flags.String("workspace", "", "workspace slug")
	if e = flags.Parse(args[2:]); e != nil {
		return e
	}
	if flags.NArg() != 0 || !regexp.MustCompile(`^[a-z0-9]+(?:-[a-z0-9]+)*$`).MatchString(*workspace) || len(*workspace) < 2 || len(*workspace) > 63 {
		return errors.New("use --workspace with 2–63 lowercase letters, numbers, and hyphens")
	}
	fmt.Fprint(os.Stderr, "Account email: ")
	email, e := bufio.NewReader(os.Stdin).ReadString('\n')
	if e != nil {
		return errors.New("could not read email")
	}
	password, e := secret("Account password: ")
	if e != nil {
		return e
	}
	client := newClient(base)
	var login struct {
		MFA          bool `json:"mfaRequired"`
		EmailEnabled bool `json:"emailEnabled"`
	}
	if e = client.request("POST", "/api/auth/login", map[string]string{"email": strings.TrimSpace(email), "password": password}, &login); e != nil {
		return e
	}
	if login.MFA {
		prompt := "Authenticator or recovery code: "
		if login.EmailEnabled {
			prompt = "Email or recovery code: "
		}
		code, err := secret(prompt)
		if err != nil {
			return err
		}
		if e = client.request("POST", "/api/auth/security", map[string]string{"action": "login-verify", "code": code, "method": func() string {
			if login.EmailEnabled && len(code) == 6 {
				return "email"
			}
			return "recovery"
		}()}, nil); e != nil {
			return e
		}
	}
	password = ""
	defer client.request("POST", "/api/auth/logout", map[string]string{}, nil)
	var list struct {
		Clusters []struct {
			Name string `json:"name"`
		} `json:"clusters"`
	}
	if e = client.request("GET", "/api/clusters", nil, &list); e != nil {
		return e
	}
	exists := false
	for _, c := range list.Clusters {
		if strings.EqualFold(c.Name, *workspace) {
			exists = true
			break
		}
	}
	clusterPassword, e := secret("Cluster password: ")
	if e != nil {
		return e
	}
	if !exists {
		confirm, e := secret("Confirm new cluster password: ")
		if e != nil {
			return e
		}
		if confirm != clusterPassword {
			return errors.New("cluster passwords do not match")
		}
		if e = client.request("POST", "/api/clusters", map[string]string{"name": *workspace, "plan": "Developer", "topology": "Custom", "audience": "Personal", "useCase": "", "provider": "", "password": clusterPassword}, nil); e != nil {
			return e
		}
	}
	var result struct {
		ClusterID  string `json:"clusterId"`
		Connection struct {
			ID string `json:"id"`
		} `json:"connection"`
	}
	if e = client.request("POST", "/api/cli/connect", map[string]string{"name": *workspace, "password": clusterPassword}, &result); e != nil {
		return e
	}
	fmt.Printf("Connected to %s\nCluster: %s\nConnection: %s\n", base, result.ClusterID, result.Connection.ID)
	return nil
}
func main() {
	if len(os.Args) == 2 && (os.Args[1] == "--help" || os.Args[1] == "-h") {
		fmt.Println("pollybase connect https://your-pollybase.example --workspace my-workspace")
		return
	}
	if e := run(os.Args[1:]); e != nil {
		fmt.Fprintln(os.Stderr, e)
		os.Exit(1)
	}
}
