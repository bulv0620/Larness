ALTER TABLE `browser_sessions` ADD `origin` text;--> statement-breakpoint
CREATE INDEX `idx_browser_sessions_origin` ON `browser_sessions` (`origin`);--> statement-breakpoint
ALTER TABLE `device_requests` ADD `access_kind` text;--> statement-breakpoint
ALTER TABLE `device_requests` ADD `binding_revision` integer;--> statement-breakpoint
ALTER TABLE `webauthn_challenges` ADD `origin` text;--> statement-breakpoint
ALTER TABLE `webauthn_credentials` ADD `rp_id` text;--> statement-breakpoint
CREATE INDEX `idx_webauthn_credentials_rp` ON `webauthn_credentials` (`rp_id`);--> statement-breakpoint
UPDATE `device_requests`
SET `access_kind` = CASE
  WHEN `client_origin` GLOB 'http://localhost:*' THEN 'localhost'
  WHEN `client_origin` GLOB 'http://127.0.0.1:*'
    OR substr(`client_origin`, 1, 13) = 'http://[::1]:' THEN 'loopback-ip'
  WHEN `client_origin` LIKE 'https://%' THEN 'https'
  ELSE NULL
END
WHERE `access_kind` IS NULL;--> statement-breakpoint
UPDATE `device_requests`
SET `status` = 'expired',
    `code_hash` = NULL,
    `code_expires_at` = NULL,
    `enrollment_token_hash` = NULL,
    `enrollment_expires_at` = NULL
WHERE `status` IN ('pending', 'approved', 'enrollment_pending');--> statement-breakpoint
UPDATE `browser_sessions`
SET `revoked_at` = COALESCE(`revoked_at`, CAST(strftime('%s', 'now') AS INTEGER) * 1000)
WHERE `origin` IS NULL;--> statement-breakpoint
UPDATE `webauthn_challenges`
SET `consumed_at` = COALESCE(`consumed_at`, `created_at`)
WHERE `origin` IS NULL;--> statement-breakpoint
UPDATE `webauthn_credentials`
SET `rp_id` = (
  SELECT lower(
    CASE
      WHEN instr(substr(dr.`client_origin`, instr(dr.`client_origin`, '://') + 3), ':') > 0
      THEN substr(
        substr(dr.`client_origin`, instr(dr.`client_origin`, '://') + 3),
        1,
        instr(substr(dr.`client_origin`, instr(dr.`client_origin`, '://') + 3), ':') - 1
      )
      ELSE substr(dr.`client_origin`, instr(dr.`client_origin`, '://') + 3)
    END
  )
  FROM `trusted_devices` td
  JOIN `device_requests` dr ON dr.`id` = td.`created_by_request_id`
  WHERE td.`id` = `webauthn_credentials`.`device_id`
    AND dr.`client_origin` IS NOT NULL
    AND (dr.`client_origin` LIKE 'http://%' OR dr.`client_origin` LIKE 'https://%')
    AND instr(dr.`client_origin`, '://') > 0
    AND length(substr(dr.`client_origin`, instr(dr.`client_origin`, '://') + 3)) > 0
    AND substr(dr.`client_origin`, instr(dr.`client_origin`, '://') + 3, 1) <> '['
    AND instr(substr(dr.`client_origin`, instr(dr.`client_origin`, '://') + 3), '/') = 0
    AND instr(substr(dr.`client_origin`, instr(dr.`client_origin`, '://') + 3), '?') = 0
    AND instr(substr(dr.`client_origin`, instr(dr.`client_origin`, '://') + 3), '#') = 0
    AND instr(substr(dr.`client_origin`, instr(dr.`client_origin`, '://') + 3), '@') = 0
)
WHERE `rp_id` IS NULL;--> statement-breakpoint
UPDATE `webauthn_credentials` SET `rp_id` = NULL WHERE `rp_id` = '';
