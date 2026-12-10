from app.core.config import BACKEND_DIR, Settings


def test_health_reports_ok(client):
    response = client.get("/api/v1/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["database"] == "ok"
    assert body["app"] == "lockin."


def test_unknown_route_is_404(client):
    assert client.get("/api/v1/does-not-exist").status_code == 404


def test_cors_origins_accept_comma_separated_string():
    settings = Settings(cors_origins="http://a.test, http://b.test", _env_file=None)
    assert settings.cors_origins == ["http://a.test", "http://b.test"]


def test_relative_sqlite_path_is_anchored_to_backend_dir():
    settings = Settings(database_url="sqlite:///./lockin.db", _env_file=None)
    assert settings.database_url == f"sqlite:///{(BACKEND_DIR / 'lockin.db').resolve()}"


def test_postgres_url_is_left_untouched():
    url = "postgresql+psycopg://u:p@localhost:5432/lockin"
    assert Settings(database_url=url, _env_file=None).database_url == url
