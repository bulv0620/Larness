CREATE TABLE `input_requests` (
	`id` text PRIMARY KEY NOT NULL,
	`turn_id` text NOT NULL,
	`session_id` text NOT NULL,
	`tool_call_id` text NOT NULL,
	`kind` text DEFAULT 'question' NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`questions_json` text NOT NULL,
	`answers_json` text,
	`expires_at` integer NOT NULL,
	`resolved_at` integer,
	`resolved_by` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`turn_id`) REFERENCES `turns`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`session_id`) REFERENCES `sessions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_input_requests_turn_status` ON `input_requests` (`turn_id`,`status`);--> statement-breakpoint
CREATE INDEX `idx_input_requests_session_status` ON `input_requests` (`session_id`,`status`);--> statement-breakpoint
CREATE INDEX `idx_input_requests_expiry` ON `input_requests` (`expires_at`);