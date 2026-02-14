"""Tests for xTB charge and Fukui function calculations."""

import unittest.mock

import numpy as np
import pytest


@pytest.mark.anyio
class TestXtbCharges:
    """Tests for xTB-specific charge/Fukui calculations in local-descriptors."""

    async def test_charge_method_is_gfn2_or_gasteiger(self, client):
        resp = await client.get("/api/local-descriptors", params={"smiles": "CCO"})
        data = resp.json()
        assert data["charge_method"] in ("GFN2-xTB", "Gasteiger")

    async def test_all_atoms_have_charge(self, client):
        resp = await client.get("/api/local-descriptors", params={"smiles": "CCO"})
        atoms = resp.json()["atoms"]
        for atom in atoms:
            assert atom["charge"] is not None

    async def test_neutral_molecule_charges_sum_near_zero(self, client):
        """For a neutral molecule, xTB charges should approximately sum to zero."""
        resp = await client.get("/api/local-descriptors", params={"smiles": "CCO"})
        data = resp.json()
        atoms = data["atoms"]
        total_charge = sum(a["charge"] for a in atoms)
        # Gasteiger charges may not sum exactly to zero, allow wider tolerance
        if data["charge_method"] == "GFN2-xTB":
            assert abs(total_charge) < 0.05
        else:
            assert abs(total_charge) < 0.5

    async def test_oxygen_has_negative_charge(self, client):
        """Oxygen in ethanol should bear a negative partial charge."""
        resp = await client.get("/api/local-descriptors", params={"smiles": "CCO"})
        atoms = resp.json()["atoms"]
        oxygen_atoms = [a for a in atoms if a["element"] == "O"]
        assert len(oxygen_atoms) > 0
        for o in oxygen_atoms:
            assert o["charge"] < 0


@pytest.mark.anyio
class TestXtbAvailable:
    """Tests that only run when xTB is actually available."""

    async def test_xtb_charge_method(self, client):
        import app as app_module
        if not app_module.XTB_AVAILABLE:
            pytest.skip("xTB not available")
        resp = await client.get("/api/local-descriptors", params={"smiles": "CCO"})
        assert resp.json()["charge_method"] == "GFN2-xTB"

    async def test_fukui_values_present(self, client):
        import app as app_module
        if not app_module.XTB_AVAILABLE:
            pytest.skip("xTB not available")
        resp = await client.get("/api/local-descriptors", params={"smiles": "CCO"})
        atoms = resp.json()["atoms"]
        for atom in atoms:
            assert atom["fukui_plus"] is not None
            assert atom["fukui_minus"] is not None
            assert atom["fukui_radical"] is not None

    async def test_fukui_radical_is_average(self, client):
        """fukui_radical should approximately equal (fukui_plus + fukui_minus) / 2."""
        import app as app_module
        if not app_module.XTB_AVAILABLE:
            pytest.skip("xTB not available")
        resp = await client.get("/api/local-descriptors", params={"smiles": "CCO"})
        atoms = resp.json()["atoms"]
        for atom in atoms:
            expected = (atom["fukui_plus"] + atom["fukui_minus"]) / 2.0
            assert abs(atom["fukui_radical"] - expected) < 0.01


@pytest.mark.anyio
class TestGasteigerFallback:
    """Tests for the Gasteiger charge fallback when xTB is unavailable."""

    async def test_gasteiger_fallback(self, client):
        import app as app_module
        original = app_module.XTB_AVAILABLE
        try:
            app_module.XTB_AVAILABLE = False
            resp = await client.get("/api/local-descriptors", params={"smiles": "CCO"})
            data = resp.json()
            assert data["charge_method"] == "Gasteiger"
            for atom in data["atoms"]:
                assert atom["charge"] is not None
                assert atom["fukui_plus"] is None
                assert atom["fukui_minus"] is None
                assert atom["fukui_radical"] is None
        finally:
            app_module.XTB_AVAILABLE = original
