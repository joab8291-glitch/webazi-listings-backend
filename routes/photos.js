const express = require('express');
const pool = require('../db');
const requireAdmin = require('../middleware/auth');
const router = express.Router();

router.post('/', requireAdmin, async (req, res) => {
  const { listing_id, image_url, is_cover, sort_order } = req.body;
  if (!listing_id || !image_url) {
    return res.status(400).json({ error: 'listing_id and image_url are required' });
  }
  try {
    if (is_cover) {
      await pool.query('UPDATE photos SET is_cover = false WHERE listing_id = $1', [listing_id]);
    }
    const result = await pool.query(
      `INSERT INTO photos (listing_id, image_url, is_cover, sort_order) VALUES ($1, $2, $3, $4) RETURNING *`,
      [listing_id, image_url, is_cover || false, sort_order || 0]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error('Error saving photo:', err);
    res.status(500).json({ error: 'Failed to save photo' });
  }
});

router.put('/:id', requireAdmin, async (req, res) => {
  const { is_cover, sort_order } = req.body;
  try {
    if (is_cover) {
      const photo = await pool.query('SELECT listing_id FROM photos WHERE id = $1', [req.params.id]);
      if (photo.rows.length === 0) {
        return res.status(404).json({ error: 'Photo not found' });
      }
      await pool.query('UPDATE photos SET is_cover = false WHERE listing_id = $1', [photo.rows[0].listing_id]);
    }
    const result = await pool.query(
      `UPDATE photos SET is_cover = COALESCE($1, is_cover), sort_order = COALESCE($2, sort_order) WHERE id = $3 RETURNING *`,
      [is_cover, sort_order, req.params.id]
    );
    res.json(result.rows[0]);
  } catch (err) {
    console.error('Error updating photo:', err);
    res.status(500).json({ error: 'Failed to update photo' });
  }
});

router.delete('/:id', requireAdmin, async (req, res) => {
  try {
    const result = await pool.query('DELETE FROM photos WHERE id = $1 RETURNING *', [req.params.id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Photo not found' });
    }
    res.json({ message: 'Photo deleted' });
  } catch (err) {
    console.error('Error deleting photo:', err);
    res.status(500).json({ error: 'Failed to delete photo' });
  }
});

module.exports = router;
