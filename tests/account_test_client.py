"""HTTP helpers for the disposable GameFlix integration tests."""
import json
import os
import urllib.error
import urllib.request

def request(path, status=200, method="GET", body=None, token=None):
    headers = {"Accept": "*/*"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    data = None
    if body is not None:
        headers["Content-Type"] = "application/json"
        data = json.dumps(body).encode()
    req = urllib.request.Request(os.environ["BASE"] + path, method=method, headers=headers, data=data)
    try:
        response = urllib.request.urlopen(req, timeout=15)
    except urllib.error.HTTPError as error:
        response = error
    with response:
        payload = response.read()
        expected = status if isinstance(status, tuple) else (status,)
        assert response.status in expected, (method, path, response.status, payload)
        if payload and response.headers.get_content_type() == "application/json":
            return json.loads(payload)
        return payload


def login(email, password, status=200):
    result = request("/api/auth/login", status, "POST", {"email": email, "password": password})
    return result.get("token")


