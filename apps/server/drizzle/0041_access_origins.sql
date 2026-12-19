CREATE TABLE `access_origins` (
	`origin` text PRIMARY KEY NOT NULL,
	`enabled` integer DEFAULT false NOT NULL,
	`revision` integer NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT "access_origins_enabled" CHECK("access_origins"."enabled" IN (0, 1)),
	CONSTRAINT "access_origins_revision" CHECK("access_origins"."revision" > 0),
	CONSTRAINT "access_origins_origin" CHECK(length("access_origins"."origin") > 8 AND substr("access_origins"."origin", 1, 8) = 'https://')
);
--> statement-breakpoint
INSERT INTO `access_origins` (`origin`, `enabled`, `revision`, `created_at`, `updated_at`)
SELECT
	`value`,
	1,
	CAST((SELECT `value` FROM `app_meta` WHERE `key` = 'access_binding_revision') AS INTEGER),
	CAST(strftime('%s', 'now') AS INTEGER) * 1000,
	CAST(strftime('%s', 'now') AS INTEGER) * 1000
FROM `app_meta`
WHERE `key` = 'access_external_origin'
	AND EXISTS (
		SELECT 1 FROM `app_meta` AS rev
		WHERE rev.`key` = 'access_binding_revision'
			AND rev.`value` GLOB '[1-9]*'
			AND rev.`value` NOT GLOB '*[^0-9]*'
	);--> statement-breakpoint
WITH `candidates` AS (
	SELECT
		dr.`client_origin` AS origin,
		CASE
			WHEN instr(substr(dr.`client_origin`, 9), ':') > 0
			THEN substr(substr(dr.`client_origin`, 9), 1, instr(substr(dr.`client_origin`, 9), ':') - 1)
			ELSE substr(dr.`client_origin`, 9)
		END AS host,
		CASE
			WHEN instr(substr(dr.`client_origin`, 9), ':') > 0
			THEN substr(substr(dr.`client_origin`, 9), instr(substr(dr.`client_origin`, 9), ':') + 1)
			ELSE NULL
		END AS port,
		c.`rp_id` AS rp_id
	FROM `webauthn_credentials` c
	JOIN `trusted_devices` td ON td.`id` = c.`device_id`
	JOIN `device_requests` dr ON dr.`id` = td.`created_by_request_id`
	WHERE c.`rp_id` IS NOT NULL
		AND c.`rp_id` <> ''
		AND dr.`client_origin` IS NOT NULL
		AND substr(dr.`client_origin`, 1, 8) = 'https://'
		AND length(dr.`client_origin`) > 8
		AND dr.`client_origin` = lower(dr.`client_origin`)
		AND instr(substr(dr.`client_origin`, 9), '/') = 0
		AND instr(substr(dr.`client_origin`, 9), '?') = 0
		AND instr(substr(dr.`client_origin`, 9), '#') = 0
		AND instr(substr(dr.`client_origin`, 9), '@') = 0
		AND instr(substr(dr.`client_origin`, 9), '[') = 0
		AND instr(substr(dr.`client_origin`, 9), ']') = 0
		AND instr(substr(dr.`client_origin`, 9), ' ') = 0
		AND instr(dr.`client_origin`, char(9)) = 0
		AND instr(dr.`client_origin`, char(10)) = 0
		AND instr(dr.`client_origin`, char(13)) = 0
		AND c.`rp_id` = lower(c.`rp_id`)
		AND instr(c.`rp_id`, ':') = 0
		AND instr(c.`rp_id`, '/') = 0
		AND instr(c.`rp_id`, ' ') = 0
		AND c.`rp_id` GLOB '*[a-z]*'
)
INSERT OR IGNORE INTO `access_origins` (`origin`, `enabled`, `revision`, `created_at`, `updated_at`)
SELECT DISTINCT
	origin,
	0,
	1,
	CAST(strftime('%s', 'now') AS INTEGER) * 1000,
	CAST(strftime('%s', 'now') AS INTEGER) * 1000
FROM `candidates`
WHERE host = rp_id
	AND (
		port IS NULL
		OR (
			port GLOB '[0-9]*'
			AND port NOT GLOB '*[^0-9]*'
			AND port <> '443'
			AND CAST(port AS INTEGER) BETWEEN 1 AND 65535
		)
	);--> statement-breakpoint
UPDATE `browser_sessions` SET `revoked_at` = CAST(strftime('%s', 'now') AS INTEGER) * 1000 WHERE `revoked_at` IS NULL;--> statement-breakpoint
UPDATE `webauthn_challenges` SET `consumed_at` = CAST(strftime('%s', 'now') AS INTEGER) * 1000 WHERE `consumed_at` IS NULL;--> statement-breakpoint
UPDATE `device_requests`
SET `status` = 'expired',
	`code_hash` = NULL,
	`code_expires_at` = NULL,
	`enrollment_token_hash` = NULL,
	`enrollment_expires_at` = NULL
WHERE `status` IN ('pending', 'approved', 'enrollment_pending');--> statement-breakpoint
DELETE FROM `app_meta` WHERE `key` IN ('access_external_origin', 'access_binding_revision');
