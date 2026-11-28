CREATE TABLE IF NOT EXISTS studiolab_materials (owner TEXT NOT NULL, id TEXT NOT NULL, metadata TEXT NOT NULL, extracted_text TEXT NOT NULL, PRIMARY KEY (owner, id));
CREATE TABLE IF NOT EXISTS studiolab_shared_chunks (id TEXT NOT NULL, part INTEGER NOT NULL, payload TEXT NOT NULL, bytes INTEGER NOT NULL, PRIMARY KEY (id, part));
