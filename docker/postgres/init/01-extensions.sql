-- Runs only when the volume is created for the first time.
CREATE EXTENSION IF NOT EXISTS btree_gist;
CREATE EXTENSION IF NOT EXISTS citext;

-- Separate database for integration tests
CREATE DATABASE seorafa_test;
\connect seorafa_test
CREATE EXTENSION IF NOT EXISTS btree_gist;
CREATE EXTENSION IF NOT EXISTS citext;
