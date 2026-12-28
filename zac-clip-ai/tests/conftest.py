"""Every test gets its own database and data folder. Nothing here touches the internet or a real account."""
import os
import sys
import tempfile
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path[:0] = [str(ROOT), str(ROOT / "tests")]
os.environ.setdefault("ZACCLIP_DATA", tempfile.mkdtemp(prefix="zacclip-test-"))
os.environ.setdefault("ZACCLIP_WORKER_DATA", tempfile.mkdtemp(prefix="zacclip-testw-"))
os.environ["ZACCLIP_KEYRING"] = "0"
os.environ["ZACCLIP_BEACON_PORT"] = "18499"

import simulators  # noqa: E402

SIM = simulators.start()
for k, v in {"YT_AUTH": "/yt/auth", "YT_TOKEN": "/yt/token", "YT_API": "/yt", "YT_ANALYTICS": "/yta", "TT_AUTH": "/tt/auth", "TT_API": "/tt",
             "IG_AUTH": "/igauth", "IG_API": "/ig", "IG_UPLOAD": "/igup"}.items():
    os.environ["ZACCLIP_" + k] = SIM.url + v

import pytest  # noqa: E402
from zacclip import config, db, security  # noqa: E402


@pytest.fixture(autouse=True)
def fresh(tmp_path, monkeypatch):
    monkeypatch.setattr(config, "DATA", tmp_path / "data")
    config.DATA.mkdir()
    monkeypatch.setattr(security, "_fernet", None)
    db.connect(config.DATA / "zacclip.db")
    SIM.reset()
    yield


@pytest.fixture
def sim():
    return SIM
