CREATE TABLE IF NOT EXISTS studiolab_libraries (
  owner TEXT PRIMARY KEY
);
CREATE TABLE IF NOT EXISTS studiolab_materials (
  owner TEXT NOT NULL,
  id TEXT NOT NULL,
  metadata TEXT NOT NULL,
  extracted_text TEXT NOT NULL,
  PRIMARY KEY (owner, id)
);
