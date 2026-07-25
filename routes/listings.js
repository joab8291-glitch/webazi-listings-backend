const express = require('express');
const pool = require('../db');
const requireAdmin = require('../middleware/auth');
const router = express.Router();

router.get('/', async (req, res) => {
  const { estate, status } = req.query;
  try {
    let query = `
      SELECT l.*,
        COALESCE(
          json_agg(
            json_build_object('id', p.id, 'image_url', p.image_url, 'is_cover', p.is_cover, 'sort_order', p.sort_order)
            ORDER BY p.sort_order
          ) FILTER (WHERE p.id IS NOT NULL), '[]'
        ) AS photos
      FROM listings l
      LEFT JOIN photos p ON p.listing_id = l.id
      WHERE 1=1
    `;
    const params = [];
    if (estate) {
      params.push(estate);
      query += ` AND l.estate ILIKE $${params.length}`;
    }
    params.push(status || 'available');
    query += ` AND l.status = $${params.length}`;
    query += ' GROUP BY l.id ORDER BY l.created_at DESC';
    const result = await pool.query(query, params);
    res.json(result.rows);
  } catch (err) {
    console.error('Error fetching listings:', err);
    res.status(500).json({ error: 'Failed to fetch listings' });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT l.*,
        COALESCE(
          json_agg(
            json_build_object('id', p.id, 'image_url', p.image_url, 'is_cover', p.is_cover, 'sort_order', p.sort_order)
            ORDER BY p.sort_order
          ) FILTER (WHERE p.id IS NOT NULL), '[]'
        ) AS photos
      FROM listings l
      LEFT JOIN photos p ON p.listing_id = l.id
      WHERE l.id = $1
      GROUP BY l.id`,
      [req.params.id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Listing not found' });
    }
    res.json(result.rows[0]);
  } catch (err) {
    console.error('Error fetching listing:', err);
    res.status(500).json({ error: 'Failed to fetch listing' });
  }
});

router.post('/', requireAdmin, async (req, res) => {
  const { title, price, estate, bedrooms, bathrooms, description, contact_phone, verified } = req.body;
  if (!title || !price || !estate || !contact_phone) {
    return res.status(400).json({ error: 'title, price, estate, and contact_phone are required' });
  }
  try {
    const result = await pool.query(
      `INSERT INTO listings (title, price, estate, bedrooms, bathrooms, description, contact_phone, verified)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
      [title, price, estate, bedrooms || 1, bathrooms || 1, description || '', contact_phone, verified || false]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error('Error creating listing:', err);
    res.status(500).json({ error: 'Failed to create listing' });
  }
});

router.put('/:id', requireAdmin, async (req, res) => {
  const { title, price, estate, bedrooms, bathrooms, description, contact_phone, status, verified } = req.body;
  try {
    const result = await pool.query(
      `UPDATE listings SET
        title = COALESCE($1, title), price = COALESCE($2, price), estate = COALESCE($3, estate),
        bedrooms = COALESCE($4, bedrooms), bathrooms = COALESCE($5, bathrooms),
        description = COALESCE($6, description), contact_phone = COALESCE($7, contact_phone),
        status = COALESCE($8, status), verified = COALESCE($9, verified), updated_at = NOW()
       WHERE id = $10 RETURNING *`,
      [title, price, estate, bedrooms, bathrooms, description, contact_phone, status, verified, req.params.id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Listing not found' });
    }
    res.json(result.rows[0]);
  } catch (err) {
    console.error('Error updating listing:', err);
    res.status(500).json({ error: 'Failed to update listing' });
  }
});

router.delete('/:id', requireAdmin, async (req, res) => {
  try {
    if (req.query.hard === 'true') {
      await pool.query('DELETE FROM listings WHERE id = $1', [req.params.id]);
      return res.json({ message: 'Listing permanently deleted' });
    }
    const result = await pool.query(
      `UPDATE listings SET status = 'inactive', updated_at = NOW() WHERE id = $1 RETURNING *`,
      [req.params.id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Listing not found' });
    }
    res.json({ message: 'Listing marked inactive', listing: result.rows[0] });
  } catch (err) {
    console.error('Error deleting listing:', err);
    res.status(500).json({ error: 'Failed to delete listing' });
  }
});

module.exports = router;
