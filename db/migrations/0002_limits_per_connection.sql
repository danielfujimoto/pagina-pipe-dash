-- Login failures are counted per connection (a hash of the IP), so one person
-- guessing passwords can't lock the owner out from their own connection. A
-- higher cap across all connections still slows a distributed guess.
ALTER TABLE login_failures ADD COLUMN ip_hash TEXT NOT NULL DEFAULT '';
CREATE INDEX login_failures_ip ON login_failures(ip_hash, at);

-- The capture page also has a cap across all connections (worker/routes/public.ts).
CREATE INDEX lead_hits_at ON lead_hits(at);
