"""Unit tests for smiles_to_coordinates core function."""

import numpy as np
import pytest
from rdkit import Chem

from app import smiles_to_coordinates


class TestSmilesToCoordinates:
    """Tests for the smiles_to_coordinates function."""

    def test_returns_elements_and_coordinates(self):
        elements, coords = smiles_to_coordinates("CCO")
        assert isinstance(elements, list)
        assert isinstance(coords, np.ndarray)

    def test_elements_are_strings(self):
        elements, _ = smiles_to_coordinates("CCO")
        assert all(isinstance(e, str) for e in elements)

    def test_coordinates_shape(self):
        elements, coords = smiles_to_coordinates("CCO")
        assert coords.ndim == 2
        assert coords.shape == (len(elements), 3)

    def test_hydrogen_addition(self):
        """After AddHs, ethanol (CCO) should have 9 atoms (C2H5OH)."""
        elements, coords = smiles_to_coordinates("CCO")
        mol = Chem.MolFromSmiles("CCO")
        mol = Chem.AddHs(mol)
        assert len(elements) == mol.GetNumAtoms()

    def test_coordinates_finite(self):
        _, coords = smiles_to_coordinates("CCO")
        assert np.all(np.isfinite(coords))

    def test_water(self):
        elements, coords = smiles_to_coordinates("O")
        assert "O" in elements
        assert coords.shape[1] == 3

    def test_invalid_smiles_raises(self):
        with pytest.raises(ValueError, match="Invalid SMILES"):
            smiles_to_coordinates("INVALID_XYZ")

    def test_empty_smiles_raises(self):
        with pytest.raises(ValueError):
            smiles_to_coordinates("")
