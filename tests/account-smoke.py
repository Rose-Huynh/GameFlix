"""Assertions for the MySQL-backed account smoke test. Run via account-smoke.sh."""
import base64
from pathlib import Path
import sys


from account_test_client import login, request

account = "/api/users/me"
register = "/api/auth/register"
favorites = account + "/favorites"
picture = "data:image/png;base64," + base64.b64encode(Path("src/main/resources/static/favicon.png").read_bytes()).decode()
original_password = "correct-gameflix-password"
new_password = "updated-gameflix-password"
details = {"firstName": "Alex", "lastName": "Tester", "username": "orbit_player", "email": "orbit@example.com"}

if "restart" in sys.argv:
    token = login("updated@example.com", new_password)
    saved = request(account, token=token)
    assert saved["firstName"] == "Alexandria" and saved["favoritesCount"] == 1
    assert saved["avatar"] is None and saved["platforms"] == ["PC", "macOS"]
    assert request("/api/games/1")["platforms"] == ["PC", "PlayStation 5"]
    print("Profile, password, game platforms, and favorites persisted after restart.")
    sys.exit()

assert b'id="account-page"' in request("/?view=register")
assert request("/assets/account.js")
assert request("/assets/account.css")
assert request("/assets/join-gameflix.jpg")
assert request("/favicon.png")
legacy = login("legacy@example.com", "old-password")
legacy_profile = request(account, token=legacy)
assert legacy_profile["createdAt"] is None and legacy_profile["username"] is None
assert legacy_profile["email"] == "legacy@example.com"
assert "password" not in str(legacy_profile).lower()
legacy_update = dict(details, username="legacy_player", email="legacy@example.com")
assert request(account, 200, "PUT", legacy_update, legacy)["username"] == "legacy_player"
request(account, 401)
request(account, 401, "PUT", details)
request(account + "/password", 401, "PUT", {})
request("/api/users/1", 401)
payload = {"profile": details, "password": original_password, "confirmPassword": original_password, "acceptTerms": True}
invalid = {**payload, "profile": {"email": "nope"}, "password": "short", "confirmPassword": "different", "acceptTerms": False}
errors = request(register, 400, "POST", invalid)["fields"]
assert {"firstName", "lastName", "username", "email", "password", "confirmPassword", "acceptTerms"} <= errors.keys()
assert "dateOfBirth" in request(register, 400, "POST", {**payload, "profile": {**details, "dateOfBirth": "2999-01-01"}})["fields"]
request(register, 201, "POST", {**payload, "profile": {**details, "country": "Canada", "avatar": picture}})
assert "email" in request(register, 409, "POST", {**payload, "profile": {**details, "username": "unique_user"}})["fields"]
assert "username" in request(register, 409, "POST", {**payload, "profile": {**details, "username": "ORBIT_PLAYER", "email": "different@example.com"}})["fields"]

token = login(details["email"], original_password)
profile = request(account, token=token)
assert profile["createdAt"] and profile["favoritesCount"] == 0
assert profile["avatar"] is None and profile["country"] is None and "accountRole" not in profile
assert "avatar" in request(account, 400, "PUT", dict(details, avatar="data:image/png;base64,AAAA"), token)["fields"]
updated = dict(details, firstName="Alexandria", dateOfBirth="1999-04-11", country="Canada", biography="Space games.",
               platforms=["PC", "macOS"], genres=["RPG"], avatar=picture, accountRole="ADMIN", createdAt=None, id=1)
saved = request(account, 200, "PUT", updated, token)
assert saved["id"] == profile["id"] and saved["createdAt"] == profile["createdAt"]
assert saved["avatar"] == picture and saved["firstName"] == "Alexandria" and saved["platforms"] == ["PC", "macOS"]
assert saved["genres"] == ["RPG"] and saved["dateOfBirth"] == "1999-04-11" and saved["country"] == "Canada"
assert saved["biography"] == "Space games."
assert request(account, token=legacy)["email"] == "legacy@example.com"
assert "username" in request(account, 409, "PUT", dict(updated, username="legacy_player"), token)["fields"]

updated.update(email="updated@example.com", avatar=None)
assert "currentPassword" in request(account, 400, "PUT", updated, token)["fields"]
assert request(account, token=token)["email"] == details["email"]
assert "email" in request(account, 409, "PUT", dict(updated, email="legacy@example.com", currentPassword=original_password), token)["fields"]
updated.update(currentPassword=original_password)
assert request(account, 200, "PUT", updated, token)["avatar"] is None
login(details["email"], original_password, 401)
assert login("updated@example.com", original_password)
change = {"currentPassword": original_password, "password": new_password, "confirmPassword": new_password}
assert "currentPassword" in request(account + "/password", 400, "PUT", dict(change, currentPassword="incorrect"), token)["fields"]
assert "confirmPassword" in request(account + "/password", 400, "PUT", dict(change, confirmPassword="incorrect"), token)["fields"]
request(account + "/password", 204, "PUT", change, token)
login("updated@example.com", original_password, 401)
assert login("updated@example.com", new_password)

games = request("/api/games")
assert [game["title"] for game in games] == ["Orbit Test", "Untitled Course"]
assert request("/api/games/1")["platforms"] == ["PC", "PlayStation 5"]
assert request("/api/games/2")["platforms"] == []
request("/api/games/999", 404)
def popular_ids():
    return [game["id"] for game in request("/api/games?sort=popular")]

assert popular_ids() == [2, 1]
request(favorites + "/1", 204, "PUT", token=legacy)
assert popular_ids() == [1, 2]
request(favorites + "/2", 204, "PUT", token=token)
assert popular_ids() == [2, 1]
request(favorites + "/1", 204, "PUT", token=token)
assert popular_ids() == [1, 2]
request(favorites + "/1", 204, "DELETE", token=legacy)
request(favorites + "/2", 204, "DELETE", token=token)
request(favorites + "/1", 204, "PUT", token=token)
request(favorites + "/1", 204, "PUT", token=token)
assert request(favorites, token=token) == [1]
assert request(favorites, token=legacy) == []
assert request(account, token=token)["favoritesCount"] == 1
request(favorites + "/1", 204, "DELETE", token=token)
assert request(account, token=token)["favoritesCount"] == 0
request(favorites + "/1", 204, "PUT", token=token)
print("Passed registration, legacy login and update, profile privacy and validation, password changes, game platforms, and favorites.")
