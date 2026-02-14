import pytest
from httpx import ASGITransport, AsyncClient
from app import app

VALID_SMILES = "CCO"  # ethanol
INVALID_SMILES = "INVALID_SMILES_XYZ"


@pytest.fixture
def client():
    """Synchronous HTTPX client for FastAPI (ASGI) tests."""
    transport = ASGITransport(app=app)
    return AsyncClient(transport=transport, base_url="http://test")


@pytest.fixture
def valid_smiles():
    return VALID_SMILES


@pytest.fixture
def invalid_smiles():
    return INVALID_SMILES
