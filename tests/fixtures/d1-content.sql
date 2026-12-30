PRAGMA defer_foreign_keys = on;
CREATE TABLE "auth_group" ("id" integer NOT NULL PRIMARY KEY AUTOINCREMENT, "name" varchar(150) NOT NULL UNIQUE);
CREATE TABLE "auth_group_permissions" ("id" integer NOT NULL PRIMARY KEY AUTOINCREMENT, "group_id" integer NOT NULL REFERENCES "auth_group" ("id") DEFERRABLE INITIALLY DEFERRED, "permission_id" integer NOT NULL REFERENCES "auth_permission" ("id") DEFERRABLE INITIALLY DEFERRED);
CREATE TABLE "auth_permission" ("id" integer NOT NULL PRIMARY KEY AUTOINCREMENT, "content_type_id" integer NOT NULL REFERENCES "django_content_type" ("id") DEFERRABLE INITIALLY DEFERRED, "codename" varchar(100) NOT NULL, "name" varchar(255) NOT NULL);
CREATE TABLE "auth_user" ("id" integer NOT NULL PRIMARY KEY AUTOINCREMENT, "password" varchar(128) NOT NULL, "last_login" datetime NULL, "is_superuser" bool NOT NULL, "username" varchar(150) NOT NULL UNIQUE, "last_name" varchar(150) NOT NULL, "email" varchar(254) NOT NULL, "is_staff" bool NOT NULL, "is_active" bool NOT NULL, "date_joined" datetime NOT NULL, "first_name" varchar(150) NOT NULL);
CREATE TABLE "auth_user_groups" ("id" integer NOT NULL PRIMARY KEY AUTOINCREMENT, "user_id" integer NOT NULL REFERENCES "auth_user" ("id") DEFERRABLE INITIALLY DEFERRED, "group_id" integer NOT NULL REFERENCES "auth_group" ("id") DEFERRABLE INITIALLY DEFERRED);
CREATE TABLE "auth_user_user_permissions" ("id" integer NOT NULL PRIMARY KEY AUTOINCREMENT, "user_id" integer NOT NULL REFERENCES "auth_user" ("id") DEFERRABLE INITIALLY DEFERRED, "permission_id" integer NOT NULL REFERENCES "auth_permission" ("id") DEFERRABLE INITIALLY DEFERRED);
CREATE TABLE "django_admin_log" ("id" integer NOT NULL PRIMARY KEY AUTOINCREMENT, "object_id" text NULL, "object_repr" varchar(200) NOT NULL, "action_flag" smallint unsigned NOT NULL CHECK ("action_flag" >= 0), "change_message" text NOT NULL, "content_type_id" integer NULL REFERENCES "django_content_type" ("id") DEFERRABLE INITIALLY DEFERRED, "user_id" integer NOT NULL REFERENCES "auth_user" ("id") DEFERRABLE INITIALLY DEFERRED, "action_time" datetime NOT NULL);
CREATE TABLE "django_content_type" ("id" integer NOT NULL PRIMARY KEY AUTOINCREMENT, "app_label" varchar(100) NOT NULL, "model" varchar(100) NOT NULL);
CREATE TABLE "django_migrations" ("id" integer NOT NULL PRIMARY KEY AUTOINCREMENT, "app" varchar(255) NOT NULL, "name" varchar(255) NOT NULL, "applied" datetime NOT NULL);
CREATE TABLE "portfolio_achievement" ("id" integer NOT NULL PRIMARY KEY AUTOINCREMENT, "order" integer unsigned NOT NULL CHECK ("order" >= 0), "title" varchar(200) NOT NULL, "issuer" varchar(200) NOT NULL, "description" text NOT NULL, "awarded_on" date NULL, "credential_id" varchar(160) NOT NULL, "credential_url" varchar(200) NOT NULL, "visible" bool NOT NULL, "attachment" varchar(100) NOT NULL);
CREATE TABLE "portfolio_adminloginevent" ("id" integer NOT NULL PRIMARY KEY AUTOINCREMENT, "email_fingerprint" varchar(64) NOT NULL, "ip_address" char(39) NULL, "user_agent" varchar(300) NOT NULL, "outcome" varchar(30) NOT NULL, "created_at" datetime NOT NULL, "user_id" integer NULL REFERENCES "auth_user" ("id") DEFERRABLE INITIALLY DEFERRED);
CREATE TABLE "portfolio_adminotpchallenge" ("id" integer NOT NULL PRIMARY KEY AUTOINCREMENT, "code_hash" varchar(256) NOT NULL, "created_at" datetime NOT NULL, "expires_at" datetime NOT NULL, "used_at" datetime NULL, "attempts" smallint unsigned NOT NULL CHECK ("attempts" >= 0), "ip_address" char(39) NULL, "user_id" integer NOT NULL REFERENCES "auth_user" ("id") DEFERRABLE INITIALLY DEFERRED);
CREATE TABLE "portfolio_adminsecurity" ("id" integer NOT NULL PRIMARY KEY AUTOINCREMENT, "must_change_password" bool NOT NULL, "otp_enabled" bool NOT NULL, "updated_at" datetime NOT NULL, "user_id" integer NOT NULL UNIQUE REFERENCES "auth_user" ("id") DEFERRABLE INITIALLY DEFERRED, "temporary_password_consumed" bool NOT NULL);
CREATE TABLE "portfolio_blogcategory" ("id" integer NOT NULL PRIMARY KEY AUTOINCREMENT, "order" integer unsigned NOT NULL CHECK ("order" >= 0), "name" varchar(100) NOT NULL UNIQUE, "slug" varchar(110) NOT NULL UNIQUE, "description" varchar(240) NOT NULL);
CREATE TABLE "portfolio_blogpost" ("id" integer NOT NULL PRIMARY KEY AUTOINCREMENT, "title" varchar(220) NOT NULL, "slug" varchar(240) NOT NULL UNIQUE, "excerpt" varchar(360) NOT NULL, "body" text NOT NULL, "status" varchar(12) NOT NULL, "published_at" datetime NULL, "seo_title" varchar(220) NOT NULL, "seo_description" varchar(320) NOT NULL, "canonical_url" varchar(200) NOT NULL, "noindex" bool NOT NULL, "created_at" datetime NOT NULL, "updated_at" datetime NOT NULL, "category_id" bigint NULL REFERENCES "portfolio_blogcategory" ("id") DEFERRABLE INITIALLY DEFERRED, "cover_id" bigint NULL REFERENCES "portfolio_mediaasset" ("id") DEFERRABLE INITIALLY DEFERRED);
CREATE TABLE "portfolio_blogpost_tags" ("id" integer NOT NULL PRIMARY KEY AUTOINCREMENT, "blogpost_id" bigint NOT NULL REFERENCES "portfolio_blogpost" ("id") DEFERRABLE INITIALLY DEFERRED, "blogtag_id" bigint NOT NULL REFERENCES "portfolio_blogtag" ("id") DEFERRABLE INITIALLY DEFERRED);
CREATE TABLE "portfolio_blogtag" ("id" integer NOT NULL PRIMARY KEY AUTOINCREMENT, "order" integer unsigned NOT NULL CHECK ("order" >= 0), "name" varchar(80) NOT NULL UNIQUE, "slug" varchar(90) NOT NULL UNIQUE);
CREATE TABLE "portfolio_careeropportunity" ("id" integer NOT NULL PRIMARY KEY AUTOINCREMENT, "order" integer unsigned NOT NULL CHECK ("order" >= 0), "title" varchar(160) NOT NULL, "icon" varchar(40) NOT NULL, "description" text NOT NULL, "evidence" varchar(240) NOT NULL, "project_slug" varchar(50) NOT NULL, "visible" bool NOT NULL);
CREATE TABLE "portfolio_certification" ("id" integer NOT NULL PRIMARY KEY AUTOINCREMENT, "order" integer unsigned NOT NULL CHECK ("order" >= 0), "provider" varchar(200) NOT NULL, "title" varchar(200) NOT NULL, "start" varchar(20) NOT NULL, "end" varchar(20) NOT NULL, "ongoing" bool NOT NULL, "summary" text NOT NULL, "credential_url" varchar(200) NOT NULL, "scan" varchar(100) NOT NULL, "credential_id" varchar(160) NOT NULL, "visible" bool NOT NULL);
CREATE TABLE "portfolio_cmsauditlog" ("id" integer NOT NULL PRIMARY KEY AUTOINCREMENT, "action" varchar(80) NOT NULL, "model_name" varchar(100) NOT NULL, "object_id" varchar(80) NOT NULL, "summary" varchar(300) NOT NULL, "ip_address" char(39) NULL, "created_at" datetime NOT NULL, "user_id" integer NULL REFERENCES "auth_user" ("id") DEFERRABLE INITIALLY DEFERRED);
CREATE TABLE "portfolio_contactmessage" ("id" integer NOT NULL PRIMARY KEY AUTOINCREMENT, "name" varchar(120) NOT NULL, "email" varchar(200) NOT NULL, "message" text NOT NULL, "created_at" datetime NOT NULL, "ip" char(39) NULL, "emailed" bool NOT NULL, "handled" bool NOT NULL, "company" varchar(160) NOT NULL, "opportunity" varchar(20) NOT NULL, "subject" varchar(160) NOT NULL, "state" varchar(12) NOT NULL);
CREATE TABLE "portfolio_contentrevision" ("id" integer NOT NULL PRIMARY KEY AUTOINCREMENT, "model_name" varchar(120) NOT NULL, "object_id" varchar(80) NOT NULL, "version" integer unsigned NOT NULL CHECK ("version" >= 0), "action" varchar(20) NOT NULL, "before" text NOT NULL CHECK ((JSON_VALID("before") OR "before" IS NULL)), "after" text NOT NULL CHECK ((JSON_VALID("after") OR "after" IS NULL)), "created_at" datetime NOT NULL, "user_id" integer NULL REFERENCES "auth_user" ("id") DEFERRABLE INITIALLY DEFERRED);
CREATE TABLE "portfolio_education" ("id" integer NOT NULL PRIMARY KEY AUTOINCREMENT, "order" integer unsigned NOT NULL CHECK ("order" >= 0), "institution" varchar(200) NOT NULL, "credential" varchar(200) NOT NULL, "field" varchar(200) NOT NULL, "start" varchar(20) NOT NULL, "end" varchar(20) NOT NULL, "ongoing" bool NOT NULL, "summary" text NOT NULL, "url" varchar(200) NOT NULL, "document" varchar(100) NOT NULL, "result" varchar(80) NOT NULL);
CREATE TABLE "portfolio_experience" ("id" integer NOT NULL PRIMARY KEY AUTOINCREMENT, "order" integer unsigned NOT NULL CHECK ("order" >= 0), "company" varchar(180) NOT NULL, "role" varchar(180) NOT NULL, "employment_type" varchar(80) NOT NULL, "start_date" date NULL, "end_date" date NULL, "ongoing" bool NOT NULL, "summary" text NOT NULL, "responsibilities" text NOT NULL CHECK ((JSON_VALID("responsibilities") OR "responsibilities" IS NULL)), "technologies" varchar(500) NOT NULL, "visible" bool NOT NULL, "logo_id" bigint NULL REFERENCES "portfolio_mediaasset" ("id") DEFERRABLE INITIALLY DEFERRED, "project_id" bigint NULL REFERENCES "portfolio_project" ("id") DEFERRABLE INITIALLY DEFERRED, "repository_url" varchar(200) NOT NULL, "location" varchar(160) NOT NULL, "supporting_document" varchar(100) NOT NULL);
CREATE TABLE "portfolio_journeyentry" ("id" integer NOT NULL PRIMARY KEY AUTOINCREMENT, "order" integer unsigned NOT NULL CHECK ("order" >= 0), "period" varchar(40) NOT NULL, "title" varchar(200) NOT NULL, "body" text NOT NULL, "tag" varchar(40) NOT NULL);
CREATE TABLE "portfolio_learningtopic" ("id" integer NOT NULL PRIMARY KEY AUTOINCREMENT, "order" integer unsigned NOT NULL CHECK ("order" >= 0), "title" varchar(160) NOT NULL, "body" text NOT NULL, "visible" bool NOT NULL);
CREATE TABLE "portfolio_mediaasset" ("id" integer NOT NULL PRIMARY KEY AUTOINCREMENT, "title" varchar(200) NOT NULL, "slug" varchar(220) NOT NULL UNIQUE, "width" integer unsigned NOT NULL CHECK ("width" >= 0), "height" integer unsigned NOT NULL CHECK ("height" >= 0), "size_bytes" bigint unsigned NOT NULL CHECK ("size_bytes" >= 0), "file" varchar(500) NOT NULL, "alt_text" varchar(300) NOT NULL, "description" text NOT NULL, "keywords" varchar(500) NOT NULL, "category" varchar(20) NOT NULL, "creator" varchar(200) NOT NULL, "copyright_notice" varchar(300) NOT NULL, "location" varchar(200) NOT NULL, "publication" varchar(15) NOT NULL, "indexing_status" varchar(20) NOT NULL, "uploaded_at" datetime NOT NULL, "updated_at" datetime NOT NULL, "renditions" text NOT NULL CHECK ((JSON_VALID("renditions") OR "renditions" IS NULL)));
CREATE TABLE "portfolio_mediadocument" ("id" integer NOT NULL PRIMARY KEY AUTOINCREMENT, "title" varchar(200) NOT NULL, "category" varchar(20) NOT NULL, "file" varchar(500) NOT NULL, "description" varchar(400) NOT NULL, "uploaded_at" datetime NOT NULL, "updated_at" datetime NOT NULL);
CREATE TABLE "portfolio_navigationitem" ("id" integer NOT NULL PRIMARY KEY AUTOINCREMENT, "order" integer unsigned NOT NULL CHECK ("order" >= 0), "label" varchar(80) NOT NULL, "section_id" varchar(80) NOT NULL, "visible" bool NOT NULL, "is_contact_button" bool NOT NULL, "custom_url" varchar(300) NOT NULL);
CREATE TABLE "portfolio_pageseo" ("id" integer NOT NULL PRIMARY KEY AUTOINCREMENT, "page_key" varchar(50) NOT NULL UNIQUE, "title" varchar(220) NOT NULL, "description" varchar(320) NOT NULL, "canonical_url" varchar(200) NOT NULL, "noindex" bool NOT NULL, "updated_at" datetime NOT NULL, "social_image_id" bigint NULL REFERENCES "portfolio_mediaasset" ("id") DEFERRABLE INITIALLY DEFERRED);
CREATE TABLE "portfolio_portfoliopillar" ("id" integer NOT NULL PRIMARY KEY AUTOINCREMENT, "order" integer unsigned NOT NULL CHECK ("order" >= 0), "title" varchar(160) NOT NULL, "body" text NOT NULL, "project_slug" varchar(50) NOT NULL, "visible" bool NOT NULL);
CREATE TABLE "portfolio_portfoliosection" ("id" integer NOT NULL PRIMARY KEY AUTOINCREMENT, "order" integer unsigned NOT NULL CHECK ("order" >= 0), "section_id" varchar(80) NOT NULL UNIQUE, "label" varchar(80) NOT NULL, "visible" bool NOT NULL, "description" text NOT NULL, "eyebrow" varchar(120) NOT NULL, "heading" varchar(240) NOT NULL, "number" varchar(8) NOT NULL);
CREATE TABLE "portfolio_profileinterest" ("id" integer NOT NULL PRIMARY KEY AUTOINCREMENT, "order" integer unsigned NOT NULL CHECK ("order" >= 0), "label" varchar(100) NOT NULL, "body" varchar(300) NOT NULL, "visible" bool NOT NULL);
CREATE TABLE "portfolio_profilelanguage" ("id" integer NOT NULL PRIMARY KEY AUTOINCREMENT, "order" integer unsigned NOT NULL CHECK ("order" >= 0), "name" varchar(100) NOT NULL, "level" varchar(120) NOT NULL, "visible" bool NOT NULL);
CREATE TABLE "portfolio_project" ("id" integer NOT NULL PRIMARY KEY AUTOINCREMENT, "order" integer unsigned NOT NULL CHECK ("order" >= 0), "slug" varchar(50) NOT NULL UNIQUE, "title" varchar(200) NOT NULL, "category" varchar(20) NOT NULL, "tagline" varchar(200) NOT NULL, "description" text NOT NULL, "problem" text NOT NULL, "approach" text NOT NULL, "outcome" text NOT NULL, "stack" varchar(400) NOT NULL, "year" varchar(20) NOT NULL, "status" varchar(20) NOT NULL, "featured" bool NOT NULL, "is_research" bool NOT NULL, "placeholder" bool NOT NULL, "cover" varchar(100) NOT NULL, "published" bool NOT NULL, "architecture" text NOT NULL, "challenges" text NOT NULL, "implementation" text NOT NULL, "kind" varchar(20) NOT NULL, "limitations" text NOT NULL, "metrics" text NOT NULL CHECK ((JSON_VALID("metrics") OR "metrics" IS NULL)), "pipeline" text NOT NULL CHECK ((JSON_VALID("pipeline") OR "pipeline" IS NULL)), "results_table" text NOT NULL CHECK ((JSON_VALID("results_table") OR "results_table" IS NULL)), "role" varchar(200) NOT NULL, "short_title" varchar(60) NOT NULL, "gallery" text NOT NULL CHECK ((JSON_VALID("gallery") OR "gallery" IS NULL)), "highlights" text NOT NULL CHECK ((JSON_VALID("highlights") OR "highlights" IS NULL)), "canonical_url" varchar(200) NOT NULL, "noindex" bool NOT NULL, "seo_description" varchar(320) NOT NULL, "seo_title" varchar(200) NOT NULL, "completed_on" date NULL, "started_on" date NULL);
CREATE TABLE "portfolio_projectimage" ("id" integer NOT NULL PRIMARY KEY AUTOINCREMENT, "order" integer unsigned NOT NULL CHECK ("order" >= 0), "alt_text" varchar(300) NOT NULL, "caption" varchar(300) NOT NULL, "asset_id" bigint NOT NULL REFERENCES "portfolio_mediaasset" ("id") DEFERRABLE INITIALLY DEFERRED, "project_id" bigint NOT NULL REFERENCES "portfolio_project" ("id") DEFERRABLE INITIALLY DEFERRED);
CREATE TABLE "portfolio_projectlink" ("id" integer NOT NULL PRIMARY KEY AUTOINCREMENT, "order" integer unsigned NOT NULL CHECK ("order" >= 0), "label" varchar(60) NOT NULL, "url" varchar(200) NOT NULL, "project_id" bigint NOT NULL REFERENCES "portfolio_project" ("id") DEFERRABLE INITIALLY DEFERRED);
CREATE TABLE "portfolio_sitesettings" ("id" integer NOT NULL PRIMARY KEY AUTOINCREMENT, "name" varchar(160) NOT NULL, "short_name" varchar(80) NOT NULL, "initials" varchar(8) NOT NULL, "headline" varchar(220) NOT NULL, "tagline" varchar(160) NOT NULL, "introduction" text NOT NULL, "biography" text NOT NULL, "roles" text NOT NULL CHECK ((JSON_VALID("roles") OR "roles" IS NULL)), "availability_open" bool NOT NULL, "availability_label" varchar(120) NOT NULL, "availability_detail" text NOT NULL, "location" varchar(120) NOT NULL, "email" varchar(254) NOT NULL, "phone" varchar(40) NOT NULL, "show_phone" bool NOT NULL, "timezone" varchar(80) NOT NULL, "site_title" varchar(220) NOT NULL, "site_description" varchar(320) NOT NULL, "footer_text" varchar(300) NOT NULL, "copyright_text" varchar(220) NOT NULL, "resume_file" varchar(500) NOT NULL, "open_to_work" bool NOT NULL, "maintenance_mode" bool NOT NULL, "maintenance_message" varchar(300) NOT NULL, "section_order" text NOT NULL CHECK ((JSON_VALID("section_order") OR "section_order" IS NULL)), "updated_at" datetime NOT NULL, "default_social_image_id" bigint NULL REFERENCES "portfolio_mediaasset" ("id") DEFERRABLE INITIALLY DEFERRED, "favicon_image_id" bigint NULL REFERENCES "portfolio_mediaasset" ("id") DEFERRABLE INITIALLY DEFERRED, "logo_image_id" bigint NULL REFERENCES "portfolio_mediaasset" ("id") DEFERRABLE INITIALLY DEFERRED, "profile_image_id" bigint NULL REFERENCES "portfolio_mediaasset" ("id") DEFERRABLE INITIALLY DEFERRED, "bing_site_verification" varchar(200) NOT NULL, "contact_cta_href" varchar(200) NOT NULL, "contact_cta_label" varchar(80) NOT NULL, "ga4_measurement_id" varchar(40) NOT NULL, "google_site_verification" varchar(200) NOT NULL, "projects_cta_href" varchar(200) NOT NULL, "projects_cta_label" varchar(80) NOT NULL, "accent_color" varchar(7) NOT NULL, "announcement_enabled" bool NOT NULL, "announcement_text" varchar(240) NOT NULL, "announcement_url" varchar(200) NOT NULL, "brand_color" varchar(7) NOT NULL, "reduced_motion" bool NOT NULL, "default_theme" varchar(10) NOT NULL);
CREATE TABLE "portfolio_skill" ("id" integer NOT NULL PRIMARY KEY AUTOINCREMENT, "order" integer unsigned NOT NULL CHECK ("order" >= 0), "name" varchar(80) NOT NULL, "level" varchar(10) NOT NULL, "group_id" bigint NOT NULL REFERENCES "portfolio_skillgroup" ("id") DEFERRABLE INITIALLY DEFERRED, "aliases" varchar(200) NOT NULL, "icon" varchar(40) NOT NULL);
CREATE TABLE "portfolio_skillgroup" ("id" integer NOT NULL PRIMARY KEY AUTOINCREMENT, "order" integer unsigned NOT NULL CHECK ("order" >= 0), "slug" varchar(50) NOT NULL UNIQUE, "label" varchar(80) NOT NULL, "blurb" text NOT NULL);
CREATE TABLE "portfolio_sociallink" ("id" integer NOT NULL PRIMARY KEY AUTOINCREMENT, "order" integer unsigned NOT NULL CHECK ("order" >= 0), "label" varchar(80) NOT NULL, "handle" varchar(120) NOT NULL, "url" varchar(200) NOT NULL, "description" varchar(240) NOT NULL, "primary" bool NOT NULL, "visible" bool NOT NULL);
INSERT INTO "auth_permission" VALUES(1,1,'add_logentry','Can add log entry');
INSERT INTO "auth_permission" VALUES(2,1,'change_logentry','Can change log entry');
INSERT INTO "auth_permission" VALUES(3,1,'delete_logentry','Can delete log entry');
INSERT INTO "auth_permission" VALUES(4,1,'view_logentry','Can view log entry');
INSERT INTO "auth_permission" VALUES(5,2,'add_permission','Can add permission');
INSERT INTO "auth_permission" VALUES(6,2,'change_permission','Can change permission');
INSERT INTO "auth_permission" VALUES(7,2,'delete_permission','Can delete permission');
INSERT INTO "auth_permission" VALUES(8,2,'view_permission','Can view permission');
INSERT INTO "auth_permission" VALUES(9,3,'add_group','Can add group');
INSERT INTO "auth_permission" VALUES(10,3,'change_group','Can change group');
INSERT INTO "auth_permission" VALUES(11,3,'delete_group','Can delete group');
INSERT INTO "auth_permission" VALUES(12,3,'view_group','Can view group');
INSERT INTO "auth_permission" VALUES(13,4,'add_user','Can add user');
INSERT INTO "auth_permission" VALUES(14,4,'change_user','Can change user');
INSERT INTO "auth_permission" VALUES(15,4,'delete_user','Can delete user');
INSERT INTO "auth_permission" VALUES(16,4,'view_user','Can view user');
INSERT INTO "auth_permission" VALUES(17,5,'add_contenttype','Can add content type');
INSERT INTO "auth_permission" VALUES(18,5,'change_contenttype','Can change content type');
INSERT INTO "auth_permission" VALUES(19,5,'delete_contenttype','Can delete content type');
INSERT INTO "auth_permission" VALUES(20,5,'view_contenttype','Can view content type');
INSERT INTO "auth_permission" VALUES(21,6,'add_session','Can add session');
INSERT INTO "auth_permission" VALUES(22,6,'change_session','Can change session');
INSERT INTO "auth_permission" VALUES(23,6,'delete_session','Can delete session');
INSERT INTO "auth_permission" VALUES(24,6,'view_session','Can view session');
INSERT INTO "auth_permission" VALUES(25,7,'add_certification','Can add certification');
INSERT INTO "auth_permission" VALUES(26,7,'change_certification','Can change certification');
INSERT INTO "auth_permission" VALUES(27,7,'delete_certification','Can delete certification');
INSERT INTO "auth_permission" VALUES(28,7,'view_certification','Can view certification');
INSERT INTO "auth_permission" VALUES(29,8,'add_contactmessage','Can add contact message');
INSERT INTO "auth_permission" VALUES(30,8,'change_contactmessage','Can change contact message');
INSERT INTO "auth_permission" VALUES(31,8,'delete_contactmessage','Can delete contact message');
INSERT INTO "auth_permission" VALUES(32,8,'view_contactmessage','Can view contact message');
INSERT INTO "auth_permission" VALUES(33,9,'add_education','Can add education');
INSERT INTO "auth_permission" VALUES(34,9,'change_education','Can change education');
INSERT INTO "auth_permission" VALUES(35,9,'delete_education','Can delete education');
INSERT INTO "auth_permission" VALUES(36,9,'view_education','Can view education');
INSERT INTO "auth_permission" VALUES(37,10,'add_journeyentry','Can add journey entry');
INSERT INTO "auth_permission" VALUES(38,10,'change_journeyentry','Can change journey entry');
INSERT INTO "auth_permission" VALUES(39,10,'delete_journeyentry','Can delete journey entry');
INSERT INTO "auth_permission" VALUES(40,10,'view_journeyentry','Can view journey entry');
INSERT INTO "auth_permission" VALUES(41,11,'add_project','Can add project');
INSERT INTO "auth_permission" VALUES(42,11,'change_project','Can change project');
INSERT INTO "auth_permission" VALUES(43,11,'delete_project','Can delete project');
INSERT INTO "auth_permission" VALUES(44,11,'view_project','Can view project');
INSERT INTO "auth_permission" VALUES(45,12,'add_skillgroup','Can add skill group');
INSERT INTO "auth_permission" VALUES(46,12,'change_skillgroup','Can change skill group');
INSERT INTO "auth_permission" VALUES(47,12,'delete_skillgroup','Can delete skill group');
INSERT INTO "auth_permission" VALUES(48,12,'view_skillgroup','Can view skill group');
INSERT INTO "auth_permission" VALUES(49,13,'add_projectlink','Can add project link');
INSERT INTO "auth_permission" VALUES(50,13,'change_projectlink','Can change project link');
INSERT INTO "auth_permission" VALUES(51,13,'delete_projectlink','Can delete project link');
INSERT INTO "auth_permission" VALUES(52,13,'view_projectlink','Can view project link');
INSERT INTO "auth_permission" VALUES(53,14,'add_skill','Can add skill');
INSERT INTO "auth_permission" VALUES(54,14,'change_skill','Can change skill');
INSERT INTO "auth_permission" VALUES(55,14,'delete_skill','Can delete skill');
INSERT INTO "auth_permission" VALUES(56,14,'view_skill','Can view skill');
INSERT INTO "auth_permission" VALUES(57,15,'add_careeropportunity','Can add career opportunity');
INSERT INTO "auth_permission" VALUES(58,15,'change_careeropportunity','Can change career opportunity');
INSERT INTO "auth_permission" VALUES(59,15,'delete_careeropportunity','Can delete career opportunity');
INSERT INTO "auth_permission" VALUES(60,15,'view_careeropportunity','Can view career opportunity');
INSERT INTO "auth_permission" VALUES(61,16,'add_learningtopic','Can add learning topic');
INSERT INTO "auth_permission" VALUES(62,16,'change_learningtopic','Can change learning topic');
INSERT INTO "auth_permission" VALUES(63,16,'delete_learningtopic','Can delete learning topic');
INSERT INTO "auth_permission" VALUES(64,16,'view_learningtopic','Can view learning topic');
INSERT INTO "auth_permission" VALUES(65,17,'add_mediaasset','Can add media asset');
INSERT INTO "auth_permission" VALUES(66,17,'change_mediaasset','Can change media asset');
INSERT INTO "auth_permission" VALUES(67,17,'delete_mediaasset','Can delete media asset');
INSERT INTO "auth_permission" VALUES(68,17,'view_mediaasset','Can view media asset');
INSERT INTO "auth_permission" VALUES(69,18,'add_navigationitem','Can add navigation item');
INSERT INTO "auth_permission" VALUES(70,18,'change_navigationitem','Can change navigation item');
INSERT INTO "auth_permission" VALUES(71,18,'delete_navigationitem','Can delete navigation item');
INSERT INTO "auth_permission" VALUES(72,18,'view_navigationitem','Can view navigation item');
INSERT INTO "auth_permission" VALUES(73,19,'add_portfoliopillar','Can add portfolio pillar');
INSERT INTO "auth_permission" VALUES(74,19,'change_portfoliopillar','Can change portfolio pillar');
INSERT INTO "auth_permission" VALUES(75,19,'delete_portfoliopillar','Can delete portfolio pillar');
INSERT INTO "auth_permission" VALUES(76,19,'view_portfoliopillar','Can view portfolio pillar');
INSERT INTO "auth_permission" VALUES(77,20,'add_portfoliosection','Can add portfolio section');
INSERT INTO "auth_permission" VALUES(78,20,'change_portfoliosection','Can change portfolio section');
INSERT INTO "auth_permission" VALUES(79,20,'delete_portfoliosection','Can delete portfolio section');
INSERT INTO "auth_permission" VALUES(80,20,'view_portfoliosection','Can view portfolio section');
INSERT INTO "auth_permission" VALUES(81,21,'add_profileinterest','Can add profile interest');
INSERT INTO "auth_permission" VALUES(82,21,'change_profileinterest','Can change profile interest');
INSERT INTO "auth_permission" VALUES(83,21,'delete_profileinterest','Can delete profile interest');
INSERT INTO "auth_permission" VALUES(84,21,'view_profileinterest','Can view profile interest');
INSERT INTO "auth_permission" VALUES(85,22,'add_profilelanguage','Can add profile language');
INSERT INTO "auth_permission" VALUES(86,22,'change_profilelanguage','Can change profile language');
INSERT INTO "auth_permission" VALUES(87,22,'delete_profilelanguage','Can delete profile language');
INSERT INTO "auth_permission" VALUES(88,22,'view_profilelanguage','Can view profile language');
INSERT INTO "auth_permission" VALUES(89,23,'add_sociallink','Can add social link');
INSERT INTO "auth_permission" VALUES(90,23,'change_sociallink','Can change social link');
INSERT INTO "auth_permission" VALUES(91,23,'delete_sociallink','Can delete social link');
INSERT INTO "auth_permission" VALUES(92,23,'view_sociallink','Can view social link');
INSERT INTO "auth_permission" VALUES(93,24,'add_adminloginevent','Can add admin login event');
INSERT INTO "auth_permission" VALUES(94,24,'change_adminloginevent','Can change admin login event');
INSERT INTO "auth_permission" VALUES(95,24,'delete_adminloginevent','Can delete admin login event');
INSERT INTO "auth_permission" VALUES(96,24,'view_adminloginevent','Can view admin login event');
INSERT INTO "auth_permission" VALUES(97,25,'add_adminotpchallenge','Can add admin otp challenge');
INSERT INTO "auth_permission" VALUES(98,25,'change_adminotpchallenge','Can change admin otp challenge');
INSERT INTO "auth_permission" VALUES(99,25,'delete_adminotpchallenge','Can delete admin otp challenge');
INSERT INTO "auth_permission" VALUES(100,25,'view_adminotpchallenge','Can view admin otp challenge');
INSERT INTO "auth_permission" VALUES(101,26,'add_adminsecurity','Can add admin security');
INSERT INTO "auth_permission" VALUES(102,26,'change_adminsecurity','Can change admin security');
INSERT INTO "auth_permission" VALUES(103,26,'delete_adminsecurity','Can delete admin security');
INSERT INTO "auth_permission" VALUES(104,26,'view_adminsecurity','Can view admin security');
INSERT INTO "auth_permission" VALUES(105,27,'add_cmsauditlog','Can add cms audit log');
INSERT INTO "auth_permission" VALUES(106,27,'change_cmsauditlog','Can change cms audit log');
INSERT INTO "auth_permission" VALUES(107,27,'delete_cmsauditlog','Can delete cms audit log');
INSERT INTO "auth_permission" VALUES(108,27,'view_cmsauditlog','Can view cms audit log');
INSERT INTO "auth_permission" VALUES(109,28,'add_experience','Can add experience');
INSERT INTO "auth_permission" VALUES(110,28,'change_experience','Can change experience');
INSERT INTO "auth_permission" VALUES(111,28,'delete_experience','Can delete experience');
INSERT INTO "auth_permission" VALUES(112,28,'view_experience','Can view experience');
INSERT INTO "auth_permission" VALUES(113,29,'add_pageseo','Can add page seo');
INSERT INTO "auth_permission" VALUES(114,29,'change_pageseo','Can change page seo');
INSERT INTO "auth_permission" VALUES(115,29,'delete_pageseo','Can delete page seo');
INSERT INTO "auth_permission" VALUES(116,29,'view_pageseo','Can view page seo');
INSERT INTO "auth_permission" VALUES(117,30,'add_sitesettings','Can add website settings');
INSERT INTO "auth_permission" VALUES(118,30,'change_sitesettings','Can change website settings');
INSERT INTO "auth_permission" VALUES(119,30,'delete_sitesettings','Can delete website settings');
INSERT INTO "auth_permission" VALUES(120,30,'view_sitesettings','Can view website settings');
INSERT INTO "auth_permission" VALUES(121,31,'add_projectimage','Can add project image');
INSERT INTO "auth_permission" VALUES(122,31,'change_projectimage','Can change project image');
INSERT INTO "auth_permission" VALUES(123,31,'delete_projectimage','Can delete project image');
INSERT INTO "auth_permission" VALUES(124,31,'view_projectimage','Can view project image');
INSERT INTO "auth_permission" VALUES(125,32,'add_achievement','Can add achievement');
INSERT INTO "auth_permission" VALUES(126,32,'change_achievement','Can change achievement');
INSERT INTO "auth_permission" VALUES(127,32,'delete_achievement','Can delete achievement');
INSERT INTO "auth_permission" VALUES(128,32,'view_achievement','Can view achievement');
INSERT INTO "auth_permission" VALUES(129,33,'add_blogcategory','Can add blog category');
INSERT INTO "auth_permission" VALUES(130,33,'change_blogcategory','Can change blog category');
INSERT INTO "auth_permission" VALUES(131,33,'delete_blogcategory','Can delete blog category');
INSERT INTO "auth_permission" VALUES(132,33,'view_blogcategory','Can view blog category');
INSERT INTO "auth_permission" VALUES(133,34,'add_blogtag','Can add blog tag');
INSERT INTO "auth_permission" VALUES(134,34,'change_blogtag','Can change blog tag');
INSERT INTO "auth_permission" VALUES(135,34,'delete_blogtag','Can delete blog tag');
INSERT INTO "auth_permission" VALUES(136,34,'view_blogtag','Can view blog tag');
INSERT INTO "auth_permission" VALUES(137,35,'add_blogpost','Can add blog post');
INSERT INTO "auth_permission" VALUES(138,35,'change_blogpost','Can change blog post');
INSERT INTO "auth_permission" VALUES(139,35,'delete_blogpost','Can delete blog post');
INSERT INTO "auth_permission" VALUES(140,35,'view_blogpost','Can view blog post');
INSERT INTO "auth_permission" VALUES(141,36,'add_contentrevision','Can add content revision');
INSERT INTO "auth_permission" VALUES(142,36,'change_contentrevision','Can change content revision');
INSERT INTO "auth_permission" VALUES(143,36,'delete_contentrevision','Can delete content revision');
INSERT INTO "auth_permission" VALUES(144,36,'view_contentrevision','Can view content revision');
INSERT INTO "auth_permission" VALUES(145,37,'add_mediadocument','Can add media document');
INSERT INTO "auth_permission" VALUES(146,37,'change_mediadocument','Can change media document');
INSERT INTO "auth_permission" VALUES(147,37,'delete_mediadocument','Can delete media document');
INSERT INTO "auth_permission" VALUES(148,37,'view_mediadocument','Can view media document');
INSERT INTO "django_content_type" VALUES(1,'admin','logentry');
INSERT INTO "django_content_type" VALUES(2,'auth','permission');
INSERT INTO "django_content_type" VALUES(3,'auth','group');
INSERT INTO "django_content_type" VALUES(4,'auth','user');
INSERT INTO "django_content_type" VALUES(5,'contenttypes','contenttype');
INSERT INTO "django_content_type" VALUES(6,'sessions','session');
INSERT INTO "django_content_type" VALUES(7,'portfolio','certification');
INSERT INTO "django_content_type" VALUES(8,'portfolio','contactmessage');
INSERT INTO "django_content_type" VALUES(9,'portfolio','education');
INSERT INTO "django_content_type" VALUES(10,'portfolio','journeyentry');
INSERT INTO "django_content_type" VALUES(11,'portfolio','project');
INSERT INTO "django_content_type" VALUES(12,'portfolio','skillgroup');
INSERT INTO "django_content_type" VALUES(13,'portfolio','projectlink');
INSERT INTO "django_content_type" VALUES(14,'portfolio','skill');
INSERT INTO "django_content_type" VALUES(15,'portfolio','careeropportunity');
INSERT INTO "django_content_type" VALUES(16,'portfolio','learningtopic');
INSERT INTO "django_content_type" VALUES(17,'portfolio','mediaasset');
INSERT INTO "django_content_type" VALUES(18,'portfolio','navigationitem');
INSERT INTO "django_content_type" VALUES(19,'portfolio','portfoliopillar');
INSERT INTO "django_content_type" VALUES(20,'portfolio','portfoliosection');
INSERT INTO "django_content_type" VALUES(21,'portfolio','profileinterest');
INSERT INTO "django_content_type" VALUES(22,'portfolio','profilelanguage');
INSERT INTO "django_content_type" VALUES(23,'portfolio','sociallink');
INSERT INTO "django_content_type" VALUES(24,'portfolio','adminloginevent');
INSERT INTO "django_content_type" VALUES(25,'portfolio','adminotpchallenge');
INSERT INTO "django_content_type" VALUES(26,'portfolio','adminsecurity');
INSERT INTO "django_content_type" VALUES(27,'portfolio','cmsauditlog');
INSERT INTO "django_content_type" VALUES(28,'portfolio','experience');
INSERT INTO "django_content_type" VALUES(29,'portfolio','pageseo');
INSERT INTO "django_content_type" VALUES(30,'portfolio','sitesettings');
INSERT INTO "django_content_type" VALUES(31,'portfolio','projectimage');
INSERT INTO "django_content_type" VALUES(32,'portfolio','achievement');
INSERT INTO "django_content_type" VALUES(33,'portfolio','blogcategory');
INSERT INTO "django_content_type" VALUES(34,'portfolio','blogtag');
INSERT INTO "django_content_type" VALUES(35,'portfolio','blogpost');
INSERT INTO "django_content_type" VALUES(36,'portfolio','contentrevision');
INSERT INTO "django_content_type" VALUES(37,'portfolio','mediadocument');
INSERT INTO "django_migrations" VALUES(1,'contenttypes','0001_initial','2026-12-30 21:34:56.527177');
INSERT INTO "django_migrations" VALUES(2,'auth','0001_initial','2026-12-30 21:34:56.575559');
INSERT INTO "django_migrations" VALUES(3,'admin','0001_initial','2026-12-30 21:34:56.611464');
INSERT INTO "django_migrations" VALUES(4,'admin','0002_logentry_remove_auto_add','2026-12-30 21:34:56.654241');
INSERT INTO "django_migrations" VALUES(5,'admin','0003_logentry_add_action_flag_choices','2026-12-30 21:34:56.676049');
INSERT INTO "django_migrations" VALUES(6,'contenttypes','0002_remove_content_type_name','2026-12-30 21:34:56.743656');
INSERT INTO "django_migrations" VALUES(7,'auth','0002_alter_permission_name_max_length','2026-12-30 21:34:56.790320');
INSERT INTO "django_migrations" VALUES(8,'auth','0003_alter_user_email_max_length','2026-12-30 21:34:56.836606');
INSERT INTO "django_migrations" VALUES(9,'auth','0004_alter_user_username_opts','2026-12-30 21:34:56.867357');
INSERT INTO "django_migrations" VALUES(10,'auth','0005_alter_user_last_login_null','2026-12-30 21:34:56.913700');
INSERT INTO "django_migrations" VALUES(11,'auth','0006_require_contenttypes_0002','2026-12-30 21:34:56.921385');
INSERT INTO "django_migrations" VALUES(12,'auth','0007_alter_validators_add_error_messages','2026-12-30 21:34:56.949551');
INSERT INTO "django_migrations" VALUES(13,'auth','0008_alter_user_username_max_length','2026-12-30 21:34:56.994710');
INSERT INTO "django_migrations" VALUES(14,'auth','0009_alter_user_last_name_max_length','2026-12-30 21:34:57.028993');
INSERT INTO "django_migrations" VALUES(15,'auth','0010_alter_group_name_max_length','2026-12-30 21:34:57.073302');
INSERT INTO "django_migrations" VALUES(16,'auth','0011_update_proxy_permissions','2026-12-30 21:34:57.102938');
INSERT INTO "django_migrations" VALUES(17,'auth','0012_alter_user_first_name_max_length','2026-12-30 21:34:57.145075');
INSERT INTO "django_migrations" VALUES(18,'portfolio','0001_initial','2026-12-30 21:34:57.195394');
INSERT INTO "django_migrations" VALUES(19,'portfolio','0002_seed_content','2026-12-30 21:34:57.235899');
INSERT INTO "django_migrations" VALUES(20,'portfolio','0003_case_study_fields','2026-12-30 21:34:57.425268');
INSERT INTO "django_migrations" VALUES(21,'portfolio','0004_sync_content','2026-12-30 21:34:57.607275');
INSERT INTO "django_migrations" VALUES(22,'portfolio','0005_internship_kind','2026-12-30 21:34:57.627000');
INSERT INTO "django_migrations" VALUES(23,'portfolio','0006_gallery_highlights_contact_fields','2026-12-30 21:34:57.710527');
INSERT INTO "django_migrations" VALUES(24,'portfolio','0007_sync_content_v2','2026-12-30 21:34:57.864570');
INSERT INTO "django_migrations" VALUES(25,'portfolio','0008_sync_turfbari','2026-12-30 21:34:58.008437');
INSERT INTO "django_migrations" VALUES(26,'portfolio','0009_careeropportunity_learningtopic_mediaasset_and_more','2026-12-30 21:34:58.320479');
INSERT INTO "django_migrations" VALUES(27,'portfolio','0010_seed_editable_cms','2026-12-30 21:34:58.615835');
INSERT INTO "django_migrations" VALUES(28,'portfolio','0011_experience_project_experience_repository_url','2026-12-30 21:34:58.714712');
INSERT INTO "django_migrations" VALUES(29,'portfolio','0012_adminsecurity_temporary_password_consumed','2026-12-30 21:34:58.766010');
INSERT INTO "django_migrations" VALUES(30,'portfolio','0013_mediaasset_renditions_portfoliosection_description_and_more','2026-12-30 21:34:59.112901');
INSERT INTO "django_migrations" VALUES(31,'portfolio','0014_seed_editable_sections','2026-12-30 21:34:59.229511');
INSERT INTO "django_migrations" VALUES(32,'portfolio','0015_refresh_owner_media','2026-12-30 21:34:59.363578');
INSERT INTO "django_migrations" VALUES(33,'portfolio','0016_alter_portfoliosection_heading','2026-12-30 21:34:59.375389');
INSERT INTO "django_migrations" VALUES(34,'portfolio','0017_seed_github_stars_section','2026-12-30 21:34:59.463389');
INSERT INTO "django_migrations" VALUES(35,'portfolio','0018_achievement_blogcategory_blogtag_and_more','2026-12-30 21:35:00.193215');
INSERT INTO "django_migrations" VALUES(36,'portfolio','0019_contentrevision','2026-12-30 21:35:00.237763');
INSERT INTO "django_migrations" VALUES(37,'portfolio','0020_mediadocument_achievement_attachment_skill_icon','2026-12-30 21:35:00.292710');
INSERT INTO "django_migrations" VALUES(38,'portfolio','0021_olive_cream_palette','2026-12-30 21:35:00.539725');
INSERT INTO "django_migrations" VALUES(39,'portfolio','0022_refresh_homepage_seo','2026-12-30 21:35:00.654805');
INSERT INTO "django_migrations" VALUES(40,'portfolio','0023_creative_it_certificate_link','2026-12-30 21:35:00.732569');
INSERT INTO "django_migrations" VALUES(41,'sessions','0001_initial','2026-12-30 21:35:00.750978');
INSERT INTO "portfolio_careeropportunity" VALUES(1,0,'Junior Python Developer','code','Writing clean, tested Python — services, scripts, data pipelines and the code around ML models.','Python across every project on this site','pothpradarshak',1);
INSERT INTO "portfolio_careeropportunity" VALUES(2,1,'Junior Django Developer','server','Server-rendered Django apps and APIs: models, permissions, transactions, admin and tests.','Internship POS system · this portfolio is Django too','pos-odelltech',1);
INSERT INTO "portfolio_careeropportunity" VALUES(3,2,'Junior Machine Learning Engineer','cpu','Preparing data, training and evaluating models, and putting them behind an API that people can use.','PothPradarshak thesis · ML & DL training','pothpradarshak',1);
INSERT INTO "portfolio_careeropportunity" VALUES(4,3,'Entry-level AI / Computer Vision','eye','Object detection, real-time video pipelines and honest evaluation of what a model can and can''t do.','YOLO11 and YOLOv8 in two projects','citizencare',1);
INSERT INTO "portfolio_certification" VALUES(1,0,'Creative IT Institute','Machine Learning and Deep Learning','2025','2026',0,'Training in machine learning and deep learning with Python: data preparation, feature engineering, model training and evaluation, and neural networks.','https://drive.google.com/file/d/1ksMgNZJDvxM_kG0_k0znViW_bfR3eOrB/view?usp=sharing','','',1);
INSERT INTO "portfolio_certification" VALUES(2,1,'SR Dream IT','Digital Marketing & Graphics Design','2023','2023',0,'Hands-on training in SEO, social media marketing, and visual content production with Adobe Photoshop and Illustrator.','','','',1);
INSERT INTO "portfolio_education" VALUES(1,0,'Green University of Bangladesh','B.Sc. in Computer Science and Engineering','Computer Science and Engineering','2022','2026',0,'Completed. Coursework and independent work in software engineering, machine learning and computer vision, with a thesis in assistive computer vision (PothPradarshak).','','','');
INSERT INTO "portfolio_education" VALUES(2,1,'Maijdee City College, Noakhali','Higher Secondary Certificate','Science','2019','2021',0,'Science group. First exposure to programming and to the web fundamentals that led into a CSE degree.','','','');
INSERT INTO "portfolio_education" VALUES(3,2,'Harinarayanpur Union High School, Noakhali','Secondary School Certificate','Science','2018','2019',0,'Science group.','','','');
INSERT INTO "portfolio_experience" VALUES(1,0,'O''dell Tech Ltd.','Python/Django Developer Intern','Internship','2026-08-16','2026-09-19',0,'Worked on the company''s point-of-sale system for O''dell Tech Shopping in Python and Django, built to a written Business Requirement Specification.','["Worked in a Django codebase organised around a services layer, where all money and stock logic lives \u2014 never in views.", "Sales run inside atomic database transactions with row locks; every stock change is written to a movement ledger.", "Role-based access for four roles (Administrator, Manager, Cashier, Inventory Staff) through named capabilities checked on every view.", "Bulk product import from CSV / Excel with a preview step before anything is written.", "An automated suite of 281 tests, run against both SQLite and MySQL."]','Python, Django, MySQL, SQLite, JavaScript, HTML, CSS',1,NULL,3,'https://github.com/NahiduzzamanDipu/pos_system_odelltech','','');
INSERT INTO "portfolio_journeyentry" VALUES(17,0,'2022','Started a B.Sc. in CSE','Began Computer Science and Engineering at Green University of Bangladesh, after a science background at HSC level.','Education');
INSERT INTO "portfolio_journeyentry" VALUES(18,1,'2023','Design and digital marketing','Trained at SR Dream IT in graphics design and digital marketing — it taught me to think about the person on the other side of the screen.','Training');
INSERT INTO "portfolio_journeyentry" VALUES(19,2,'2023 – 2025','Building for the web','Moved into web development, including Jersportss — a storefront designed, built and launched end to end.','Personal projects');
INSERT INTO "portfolio_journeyentry" VALUES(20,3,'2025 – 2026','Machine Learning and Deep Learning training','Trained at Creative IT Institute and started building models with real evaluation discipline rather than tutorials.','Training');
INSERT INTO "portfolio_journeyentry" VALUES(21,4,'2026','Computer vision thesis','PothPradarshak: built the dataset, trained and evaluated a YOLO11 detector, and shipped a real-time app that speaks Bengali navigation guidance.','Academic research');
INSERT INTO "portfolio_journeyentry" VALUES(22,5,'2026','CitizenCare','A public-safety platform with citizen reporting, real-time SOS and a YOLOv8 CCTV analysis service.','Project');
INSERT INTO "portfolio_journeyentry" VALUES(23,6,'2026','Graduated in CSE','Completed the B.Sc. in Computer Science and Engineering at Green University of Bangladesh.','Education');
INSERT INTO "portfolio_journeyentry" VALUES(24,7,'Aug – Sep 2026','Python/Django Developer Intern, O''dell Tech Ltd.','Worked on the company''s Django point-of-sale system: role-based access, atomic sales with row locking, and a 281-test suite.','Internship');
INSERT INTO "portfolio_learningtopic" VALUES(1,0,'Django REST Framework','Moving from server-rendered views to clean, documented JSON APIs.',1);
INSERT INTO "portfolio_learningtopic" VALUES(2,1,'Closing the class-imbalance gap','Collecting more verified examples of PothPradarshak''s rare classes, such as stairs and curbs.',1);
INSERT INTO "portfolio_learningtopic" VALUES(3,2,'Model deployment','Serving models outside a laptop GPU: latency budgets, containers and embedded targets.',1);
INSERT INTO "portfolio_navigationitem" VALUES(1,0,'Home','top',1,0,'');
INSERT INTO "portfolio_navigationitem" VALUES(2,1,'About','about',1,0,'');
INSERT INTO "portfolio_navigationitem" VALUES(3,2,'Expertise','expertise',1,0,'');
INSERT INTO "portfolio_navigationitem" VALUES(4,3,'Projects','work',1,0,'');
INSERT INTO "portfolio_navigationitem" VALUES(5,4,'Skills','skills',1,0,'');
INSERT INTO "portfolio_navigationitem" VALUES(6,5,'Experience','experience',1,0,'');
INSERT INTO "portfolio_navigationitem" VALUES(7,6,'Education','education',1,0,'');
INSERT INTO "portfolio_navigationitem" VALUES(8,7,'Contact','contact',1,1,'');
INSERT INTO "portfolio_navigationitem" VALUES(9,10,'Writing','writing',1,0,'/blog/');
INSERT INTO "portfolio_pageseo" VALUES(1,'home','MD Nahiduzzaman Dipu | Python & Django Web Developer','MD Nahiduzzaman Dipu is a Bangladesh-based CSE graduate and early-career Python/Django developer. Explore web software, machine-learning and computer-vision projects, internship and education. Open to junior roles and freelance work.','',0,'2026-12-30 21:34:58.512970',NULL);
INSERT INTO "portfolio_pageseo" VALUES(2,'pothpradarshak','PothPradarshak — MD Nahiduzzaman Dipu','PothPradarshak (পথপ্রদর্শক, “the one who shows the way”) is my undergraduate thesis prototype: a real-time system that watches a camera feed, detects people, vehicles and footpath hazards, works out where they are relative to the walker, and speaks short guidance in Bengali or English. It is a research prototype, not a','',0,'2026-12-30 21:34:58.521780',NULL);
INSERT INTO "portfolio_pageseo" VALUES(3,'citizencare','CitizenCare — MD Nahiduzzaman Dipu','CitizenCare is a full-stack public safety platform. Citizens report incidents with photos, video and a map pin and can send an SOS; police verify reports and respond from a live command view; and a separate YOLOv8 service analyses connected camera feeds and raises alerts in real time.','',0,'2026-12-30 21:34:58.523871',NULL);
INSERT INTO "portfolio_pageseo" VALUES(4,'pos-odelltech','POS System — O''dell Tech — MD Nahiduzzaman Dipu','A complete retail point-of-sale system in Python and Django that I worked on as a Python/Django developer intern at O''dell Tech Ltd., built to O''dell Tech Shopping''s Business Requirement Specification: the counter workflow (search, cart, discount, tax, payment, invoice, stock update) plus products, inventory, suppliers','',0,'2026-12-30 21:34:58.525839',NULL);
INSERT INTO "portfolio_pageseo" VALUES(5,'turfbari','TurfBari — MD Nahiduzzaman Dipu','TurfBari is a live, multi-tenant turf-management platform and public discovery service for Bangladesh. Players can find venues, review prices and availability, and request a booking. Turf owners and managers get separate workspaces for daily operations, bookings, customers, payments and reporting.','',0,'2026-12-30 21:34:58.527773',NULL);
INSERT INTO "portfolio_pageseo" VALUES(6,'meal-management','Meal Management System — MD Nahiduzzaman Dipu','A full-stack application for shared bachelor housing: meal tracking, shopping costs, automatic meal-rate calculation, per-resident balances, group administration, reporting and notifications.','',0,'2026-12-30 21:34:58.530569',NULL);
INSERT INTO "portfolio_pageseo" VALUES(7,'jersportss','Jersportss — MD Nahiduzzaman Dipu','A sportswear storefront built and launched end to end — product pages for individual kits, photography, promo video and a responsive layout, originally served from GitHub Pages.','',0,'2026-12-30 21:34:58.532904',NULL);
INSERT INTO "portfolio_pageseo" VALUES(8,'design-marketing','Design & Marketing — MD Nahiduzzaman Dipu','Graphics design and digital marketing work carried out after training at SR Dream IT — visual content produced in Photoshop and Illustrator, plus SEO and social media campaign work.','',0,'2026-12-30 21:34:58.535211',NULL);
INSERT INTO "portfolio_portfoliopillar" VALUES(1,0,'Django backends','Role-based access, transactional sales with row locks and a 281-test suite — from my internship POS project at O''dell Tech.','pos-odelltech',1);
INSERT INTO "portfolio_portfoliopillar" VALUES(2,1,'Machine learning, measured','A YOLO11 detector trained on 2,782 hand-verified images, evaluated per class with sample sizes shown.','pothpradarshak',1);
INSERT INTO "portfolio_portfoliopillar" VALUES(3,2,'Complete systems','TurfBari connects public venue discovery and booking with multi-tenant owner and manager workspaces.','turfbari',1);
INSERT INTO "portfolio_portfoliosection" VALUES(1,0,'top','Home',1,'Computer Science graduate in Bangladesh, focused on backend development and machine learning.','Home','Building practical software with Python, Django and AI','01');
INSERT INTO "portfolio_portfoliosection" VALUES(2,1,'pillars','Highlights',1,'','Highlights','Practical software, thoughtful engineering','');
INSERT INTO "portfolio_portfoliosection" VALUES(3,2,'about','About',1,'','About me','I like software that does a job for someone.','01');
INSERT INTO "portfolio_portfoliosection" VALUES(4,3,'skills','Skills',1,'No percentages or progress bars. Each skill links to the projects that use it.','Technical skills','Skills, with the evidence attached.','02');
INSERT INTO "portfolio_portfoliosection" VALUES(5,4,'work','Projects',1,'Explore the problem, implementation, technologies and current status of each project.','Featured projects','Real projects, with their results and their limits.','03');
INSERT INTO "portfolio_portfoliosection" VALUES(6,6,'research','Thesis & research',1,'','Thesis and research','Teaching a camera to describe a footpath.','04');
INSERT INTO "portfolio_portfoliosection" VALUES(7,7,'experience','Experience',1,'Internship and project experience.','Experience','Professional experience.','05');
INSERT INTO "portfolio_portfoliosection" VALUES(8,8,'education','Education',1,'','Education and training','Education and training.','06');
INSERT INTO "portfolio_portfoliosection" VALUES(9,9,'opportunities','Career opportunities',1,'I am applying for junior Python, Django and machine learning roles.','Career opportunities','What I am looking for.','07');
INSERT INTO "portfolio_portfoliosection" VALUES(10,10,'askband','Assistant',1,'','Assistant','','');
INSERT INTO "portfolio_portfoliosection" VALUES(11,11,'contact','Contact',1,'I welcome job opportunities, internships and technical collaboration.','Contact','Have a role or project in mind?','08');
INSERT INTO "portfolio_portfoliosection" VALUES(12,5,'github','GitHub stars',1,'A live shelf of public repositories from GitHub.','On GitHub','Projects I have starred','GH');
INSERT INTO "portfolio_portfoliosection" VALUES(13,9,'writing','Writing',1,'','','Notes from building and learning.','');
INSERT INTO "portfolio_profileinterest" VALUES(1,0,'Photography','Portrait and street photography. Framing a shot is a lot like framing a problem.',1);
INSERT INTO "portfolio_profileinterest" VALUES(2,1,'Design','Visual identity and layout work in Photoshop and Illustrator, from before I moved into software.',1);
INSERT INTO "portfolio_profileinterest" VALUES(3,2,'Travelling','Seeing places outside the city — and photographing them.',1);
INSERT INTO "portfolio_profilelanguage" VALUES(1,0,'Bengali','Native',1);
INSERT INTO "portfolio_profilelanguage" VALUES(2,1,'English','Professional working proficiency',1);
INSERT INTO "portfolio_profilelanguage" VALUES(3,2,'Hindi','Conversational',1);
INSERT INTO "portfolio_profilelanguage" VALUES(4,3,'Urdu','Conversational',1);
INSERT INTO "portfolio_profilelanguage" VALUES(5,4,'German','Beginner (A1)',1);
INSERT INTO "portfolio_project" VALUES(1,0,'pothpradarshak','A Real-Time Vision-Based Framework for Object Detection and Navigation Assistance for Visually Impaired Individuals','ai-ml','A YOLO-based vision assistant that turns Dhaka footpath scenes into spoken Bengali guidance','PothPradarshak (পথপ্রদর্শক, “the one who shows the way”) is my undergraduate thesis prototype: a real-time system that watches a camera feed, detects people, vehicles and footpath hazards, works out where they are relative to the walker, and speaks short guidance in Bengali or English. It is a research prototype, not a certified mobility aid.','Off-the-shelf detectors are trained on datasets that barely represent a Dhaka footpath — parked vehicles on the pavement, broken curbs, street obstacles — and their output is a list of boxes, not something a person can act on while walking. A useful assistant has to detect the right things, decide which one matters most right now, and say it briefly without talking over itself.','I built both halves: a data pipeline that turns an unlabelled image folder into a verified, trainable dataset, and a runtime that goes from camera frame to spoken instruction. A YOLO11n detector is trained on footpath classes; a spatial layer converts each box into LEFT / CENTER / RIGHT and NEAR / MEDIUM / FAR; a navigation engine scores every detection and only speaks when something new or more urgent happens.','The full pipeline works end to end: live camera, uploaded image and uploaded video all run through detection, spatial reasoning and Bengali/English voice guidance at about 25 FPS on a laptop RTX 3050 Ti. On the held-out test split the trained model reaches precision 0.645, recall 0.404, mAP@50 0.419 and mAP@50-95 0.297 overall. It is genuinely good at the two well-represented classes — person (mAP@50 0.837) and parked vehicle (0.781) — and weaker on the rare classes, which have few examples.','Python, PyTorch, Ultralytics YOLO11, YOLO-World, FastAPI, edge-tts, pyttsx3, CUDA','2026','built',1,1,0,'',1,'Runtime: camera → frame → YOLO detector → spatial analysis → navigation engine → voice engine → web UI. Three threads keep it responsive — camera capture (newest frame wins, auto-reconnect), the vision pipeline, and text-to-speech synthesis — so a slow voice call never stalls detection.
The detector is isolated in a single module, the only one that imports Ultralytics, so the model can be swapped without touching the rest. A FastAPI backend serves the annotated video as an MJPEG stream and exposes detections and uploads (image or video analysis) over a JSON API.
Training side: build annotation set → auto-label → human review → prepare dataset (70/20/10 split) → train → validate. Each step is its own script so a stage can be re-run without redoing the others.','No labels at all. The image folder came with no annotations, so the labelling pipeline had to be built before any training could happen.
Severe class imbalance. Parked vehicles and people make up over 92% of the candidate boxes; the rarest classes are well under 1% each. The model learned what it was shown.
Being honest about tiny test sets. `stairs` scores mAP@50 0.995 — on two test boxes. That is noise, not a result, and the write-up says so.
Speech that helps rather than distracts. Announcing every detection is useless; the priority and cooldown logic took more iteration than the detector did.
Fitting training on a 4 GB laptop GPU, which constrained model size and batch.','Dataset: started from 21,359 raw, unannotated images; selected the Dhaka footpath group and removed near-duplicates with perceptual hashing, leaving 2,787 images.
Labelling: YOLO-World (open-vocabulary) proposed 24,010 candidate boxes in 5.6 minutes; 3,454 mechanical errors were filtered automatically (cross-prompt duplicates, whole-image boxes, specks) and the rest were verified by hand — 2,782 images exported.
Training: YOLO11n, 100 epochs, 640 px, batch 8 on a laptop RTX 3050 Ti with the CUDA build of PyTorch (about 11× faster than CPU on the same machine).
Priority scoring: danger class +100, centre of path +50, near +30, medium +12, with confidence as the tie-break — so a nearby hazard in the walker''s path always outranks a distant person off to the side.
Speech control: the system speaks on a new object, worsening proximity, or movement into the path, with a per-object cooldown (3 s) and a global minimum gap (1.2 s) so it never chatters.
Voice: Bengali through edge-tts (bn-BD-NabanitaNeural), English offline through pyttsx3, with the browser''s Web Speech API as a fallback.
A second, COCO-pretrained model covers twelve indoor classes (chair, bed, sink…). Those are reported separately and carry no thesis-measured accuracy.','thesis','Rare classes are weak. Accuracy drops sharply for classes with few training examples; fixing that needs more verified data per class, not more epochs.
Proximity is estimated from bounding-box area, not measured distance.
No object tracking between frames.
Single camera and viewpoint — no stereo, IMU or GPS.
Daylight data only; night performance is untested.
Bengali speech currently needs an internet connection.
Runs on a laptop GPU. A real aid needs an embedded target and an end-to-end latency budget.
Research prototype: it must not be relied on as someone''s only navigation aid.','[{"label": "mAP@50", "value": "0.419", "note": "overall, held-out test split"}, {"label": "mAP@50 \u00b7 person", "value": "0.837", "note": "878 test boxes"}, {"label": "mAP@50 \u00b7 parked vehicle", "value": "0.781", "note": "1,360 test boxes"}, {"label": "Throughput", "value": "~25 FPS", "note": "laptop RTX 3050 Ti"}, {"label": "Verified images", "value": "2,782", "note": "hand-checked labels"}]','[{"title": "Camera", "detail": "Threaded capture, newest frame wins"}, {"title": "Detection", "detail": "YOLO11n, footpath classes"}, {"title": "Spatial analysis", "detail": "Left / centre / right \u00b7 near / medium / far"}, {"title": "Navigation engine", "detail": "Priority score, events, cooldown"}, {"title": "Voice", "detail": "Bengali (edge-tts) \u00b7 English (pyttsx3)"}, {"title": "Web UI", "detail": "FastAPI \u00b7 MJPEG stream \u00b7 JSON API"}]','{"caption": "Results for seven classes on the held-out test split \u2014 YOLO11n, 100 epochs, 640 px.", "columns": ["Class", "Precision", "Recall", "mAP@50", "mAP@50-95", "Test boxes"], "rows": [["person", 0.811, 0.749, 0.837, 0.6, 878], ["parked_vehicle", 0.758, 0.688, 0.781, 0.528, 1360], ["curb", 0.413, 0.45, 0.359, 0.292, 20], ["street_obstacle", 0.404, 0.267, 0.295, 0.197, 99], ["pole", 0.263, 0.222, 0.268, 0.221, 9], ["tree", 0.372, 0.262, 0.237, 0.138, 65], ["stairs", 0.785, 1.0, 0.995, 0.697, 2]], "bar_column": 3, "support_column": 5, "support_min": 10, "footnote": "Stairs (two test boxes) and pole (nine) are too small a sample to read as evidence \u2014 a high score there is noise, not a result."}','Thesis author — dataset, training, evaluation and the real-time application','PothPradarshak','[{"src": "img/projects/pothpradarshak/video-mode", "widths": [800, 1600], "w": 1900, "h": 1450, "alt": "PothPradarshak web interface analysing a Dhaka footpath video, with detections and guidance panels", "caption": "Video mode: detections on a footpath clip, with the navigation and voice panels alongside."}, {"src": "img/projects/pothpradarshak/image-mode", "widths": [800, 1600], "w": 1900, "h": 1726, "alt": "PothPradarshak web interface in image-upload mode, analysing an indoor photo", "caption": "Image mode: an uploaded photo run through the indoor (COCO) model."}, {"src": "img/projects/pothpradarshak/per-class-map", "widths": [800, 1050], "w": 1050, "h": 750, "alt": "Bar chart of mAP@50 and mAP@50-95 for each PothPradarshak class on the held-out test split", "caption": "Per-class mAP on the held-out test split, generated by the evaluation script."}]','["YOLO11n detector trained on 2,782 hand-verified Dhaka footpath images", "Turns each detection into left / centre / right and near / far, then ranks by risk", "Spoken guidance in Bengali and English, with cooldowns so it never chatters", "Live camera, image upload and video modes served through FastAPI"]','',0,'','',NULL,NULL);
INSERT INTO "portfolio_project" VALUES(2,1,'citizencare','CitizenCare','ai-ml','A public-safety platform: citizen crime reports, real-time SOS, and YOLOv8 CCTV analysis','CitizenCare is a full-stack public safety platform. Citizens report incidents with photos, video and a map pin and can send an SOS; police verify reports and respond from a live command view; and a separate YOLOv8 service analyses connected camera feeds and raises alerts in real time.','Incident reporting is usually slow, unverified and disconnected from the people who respond. The platform needed three very different users — citizens, police and administrators — to share one system without any of them being able to see or do more than they should.','Three services with clear jobs: a React single-page app, an Express API that owns all data and permissions, and a Python detection service that only ever sees frames. Real-time events (SOS alerts, detections, report updates) travel over Socket.IO; everything else is REST.','A working three-role platform with documented API, test cases, ER diagram and a deployment checklist, released under the MIT licence. It runs locally from a seed script; it is not deployed publicly.','React, Vite, Tailwind CSS, Node.js, Express, MongoDB, Socket.IO, JWT, Python, Flask, YOLOv8, NumPy, Recharts','2026','built',1,0,0,'',1,'The React SPA (Vite, Tailwind) talks to the Express API over REST and Socket.IO. The API stores users, police stations, crime reports, emergency alerts, CCTV events, notifications and an audit log in MongoDB through Mongoose.
For CCTV, the API forwards roughly one frame per second to a Flask service running Ultralytics YOLOv8 and broadcasts any detections to police dashboards. If the AI service is down, cameras keep streaming and the UI says clearly that frames are not being analysed.
Role-specific areas — citizen app, police command view, admin portal — plus a public map that shows verified reports only, with no reporter identity.','Preventing role escalation in a system where the most privileged role (police) signs up over the public internet.
Keeping real-time channels as strictly authorised as the REST API.
Making the AI service optional, so the rest of the platform still works — and says so honestly — when it is not running.
Weapon detection: the standard COCO-trained YOLOv8 model has no gun class, so real weapon alerts need a custom-trained model.','Police accounts are not self-service: an admin creates a station, which generates a registration code that can be revealed, copied and rotated. The registration endpoint ignores any role sent in the request body.
Every request reloads the account from the database, so a demoted or disabled user loses access immediately rather than when their token expires. Socket.IO handshakes verify the JWT and re-check the account too.
Passwords are hashed with bcrypt (cost factor 12); login, registration and password changes are rate-limited; Helmet sets security headers.
Uploads are limited by a MIME allow-list, a 25 MB cap and five files per report, stored on local disk or Cloudinary.
Unverified reports are visible only to their author and staff; privileged actions are written to an append-only audit log; the last active admin cannot be demoted, disabled or deleted.
Without a Google Maps key the app degrades gracefully: pickers fall back to coordinate inputs and maps render as tables.','project','Weapons are not detected out of the box — the bundled yolov8n.pt has no gun class; a custom model must be trained first. No detection accuracy has been measured.
CCTV analysis samples about one frame per second, so it is not frame-accurate.
Maps and address search need a billed Google Maps key.
Not deployed publicly; no real-world usage data.','[]','[{"title": "React SPA", "detail": "Citizen \u00b7 police \u00b7 admin \u00b7 public map"}, {"title": "Express API", "detail": "REST + Socket.IO, JWT, role checks"}, {"title": "MongoDB", "detail": "Reports, alerts, CCTV events, audit log"}, {"title": "YOLOv8 service", "detail": "Flask, ~1 frame/sec from the API"}, {"title": "Live alerts", "detail": "Pushed to police dashboards"}]','{}','Developer — published and documented in my GitHub repository','CitizenCare','[{"src": "img/projects/citizencare/landing", "widths": [800, 1600], "w": 3360, "h": 1890, "alt": "CitizenCare landing page with entry points for the police command view and the citizen app", "caption": "Landing page: separate entry points for police and citizens."}, {"src": "img/projects/citizencare/police-reports", "widths": [800, 1600], "w": 3360, "h": 1890, "alt": "CitizenCare police view listing incident reports with verify, false and resolved actions", "caption": "Police view: each report can be verified, marked false or resolved."}, {"src": "img/projects/citizencare/report-form", "widths": [800, 1600], "w": 3360, "h": 1890, "alt": "CitizenCare citizen app on mobile showing the report-a-crime form and SOS button", "caption": "Citizen app on mobile: the report form and the SOS button."}]','["Citizens report incidents with photos, video and a map pin, and can send an SOS", "Police verify reports, answer SOS alerts and watch camera feeds from one command view", "A Flask + YOLOv8 service analyses about one CCTV frame per second", "JWT auth, bcrypt, rate limits, an audit log and role-checked Socket.IO channels"]','',0,'','',NULL,NULL);
INSERT INTO "portfolio_project" VALUES(3,2,'pos-odelltech','O''dell Tech Shopping — Point of Sale System','full-stack','A Django point-of-sale system from an internship at O''dell Tech, built to a written business specification','A complete retail point-of-sale system in Python and Django that I worked on as a Python/Django developer intern at O''dell Tech Ltd., built to O''dell Tech Shopping''s Business Requirement Specification: the counter workflow (search, cart, discount, tax, payment, invoice, stock update) plus products, inventory, suppliers, purchases, customers, employees, returns and reporting — all behind role-based access control.','A shop till has to be right about money and stock every time, under concurrent use, and it has to stop a cashier from doing a manager''s job. The specification set out 36 business requirements and twelve business rules to meet.','Server-rendered Django with one deliberate rule: all money and stock logic lives in a single services layer, never in views. Views declare the capability they need; the services enforce the business rules; the tests pin both down.','The specification''s requirements (BR-001 to BR-036) are mapped module by module in the README, and the twelve business rules are enforced in the services layer and covered by tests. The suite is 281 tests, passing on both SQLite and MySQL.','Python, Django, MySQL, SQLite, JavaScript, HTML, CSS, WhiteNoise, openpyxl','2026','built',1,0,0,'',1,'One Django app rather than eight — chosen to avoid circular imports — with modularity coming from a views package (auth, dashboard, terminal, catalog, inventory, sales, people, reports) and a services layer for stock, sales, returns and purchases. Sixteen model entities follow the specification.
Permissions are named capabilities checked by a decorator on every view; the sidebar is generated from the same capability map, so what a role can see and what it can do never drift apart.
Server-rendered templates with hand-written CSS and vanilla JavaScript — no CDN, no build step, no front-end framework — so the till works offline on a shop network. Charts are inline SVG rendered on the server. MySQL in production, SQLite for development, selected by one environment variable.','Concurrency: unique employee IDs and correct stock under parallel requests — verified with a test that runs eight threads at once.
Running the same test suite against both SQLite and MySQL, including a MySQL time-zone pitfall that made date filters return nothing.
A pinned legacy stack (Python 3.9.2, Django 4.0.3) dictated by the target host.
Keeping customer personal data off staff screens while still recognising returning customers.','Sales run inside transaction.atomic() with select_for_update() row locks, so two tills cannot sell the same last unit.
Stock changes only through one function that also writes a stock-movement row — an auditable ledger rather than a number that silently changes.
Pricing is a documented, ordered calculation; loyalty discount eligibility is re-derived on the server at checkout, and extra discount parameters posted by a client are ignored (and tested).
Four roles — Administrator, Manager, Cashier, Inventory Staff — mapped to capabilities; unauthorised access returns a styled 403.
Bulk product import from CSV or Excel with a preview step: every row is marked New, Update, Warning or Error before anything is written, then valid rows commit in one transaction.
Sales are voided, never deleted, and line items snapshot the product name and price at the time of sale.
Security: login lockout after repeated failures, PBKDF2 password hashing, secure session cookies, and staff screens that show customer numbers only — never name, email or address.
Deployment is scripted for cPanel shared hosting (Passenger WSGI, WhiteNoise for static files).','internship','Exports are CSV only; invoices print through a print stylesheet rather than generated PDFs.
Product photos are a URL field, not uploaded files.
No public sign-up by design — accounts are created by an administrator or manager.
Pinned to Python 3.9 / Django 4.0 to match the hosting environment.','[{"label": "Automated tests", "value": "281", "note": "passing on SQLite and MySQL"}, {"label": "Business requirements", "value": "36", "note": "BR-001 to BR-036"}, {"label": "Business rules", "value": "12", "note": "enforced in one services layer"}, {"label": "Roles", "value": "4", "note": "capability-based access"}]','[{"title": "Till", "detail": "Search, barcode scan, cart"}, {"title": "Pricing", "detail": "Product discount \u2192 subtotal \u2192 customer discount \u2192 tax"}, {"title": "Checkout", "detail": "Atomic transaction, row locks"}, {"title": "Stock ledger", "detail": "Every change is a movement row"}, {"title": "Invoice & reports", "detail": "Printable receipt, CSV, SVG charts"}]','{}','Python/Django Developer Intern at O''dell Tech Ltd. (16 Aug – 19 Sep 2026)','POS System — O''dell Tech','[{"src": "img/projects/pos-odelltech/new-sale", "widths": [1080], "w": 1080, "h": 511, "alt": "O''dell Tech POS new-sale screen with product search results and the shopping cart", "caption": "New sale: product search on the left, the cart with discounts and tax on the right."}, {"src": "img/projects/pos-odelltech/dashboard", "widths": [1080], "w": 1080, "h": 511, "alt": "O''dell Tech POS dashboard with today''s sales, transactions, stock alerts and best sellers", "caption": "Dashboard: today''s sales, stock alerts and best-selling products."}, {"src": "img/projects/pos-odelltech/invoice", "widths": [1080], "w": 1080, "h": 511, "alt": "O''dell Tech POS printable invoice for a completed sale", "caption": "Printable invoice generated for a completed sale."}, {"src": "img/projects/pos-odelltech/sales-report", "widths": [1080], "w": 1080, "h": 511, "alt": "O''dell Tech POS sales report with totals, discounts, refunds and net revenue for a date range", "caption": "Sales report filtered by date range, with CSV export."}]','["Till workflow: product search, barcode scan, cart, discounts, tax and invoice", "Sales run in atomic transactions with row locks, so two tills can''t sell the last unit", "Four roles mapped to named capabilities, checked on every view", "281 automated tests passing on both SQLite and MySQL"]','',0,'','',NULL,NULL);
INSERT INTO "portfolio_project" VALUES(4,3,'turfbari','TurfBari — Turf Discovery & Management Platform','full-stack','Discover a turf, check available slots and request a booking — with management tools for venue teams','TurfBari is a live, multi-tenant turf-management platform and public discovery service for Bangladesh. Players can find venues, review prices and availability, and request a booking. Turf owners and managers get separate workspaces for daily operations, bookings, customers, payments and reporting.','Turf discovery and venue operations often depend on scattered listings and manual coordination. TurfBari brings public venue information and booking requests together with tools for the people managing each venue.','I built a public discovery and booking-request flow alongside tenant-scoped owner and manager workspaces. The application separates platform administration, venue ownership and day-to-day management permissions.','TurfBari is publicly available at turfbari.onrender.com and its source is published on GitHub. I founded the project and serve as its main developer.','Python, Django, Django REST Framework, React, TypeScript, Vite, Tailwind CSS, MySQL/MariaDB, Celery, Redis','2026','live',1,0,0,'',1,'A Django and Django REST Framework backend owns authentication, business rules, tenant boundaries and the API. The React, TypeScript and Vite frontend provides the public site and role-specific dashboards. MySQL/MariaDB stores application data; the repository documents Celery and Redis for scheduled email work.
Public visitors can browse and filter venues, check slot availability and prices, and submit a booking request without creating an account. Venue teams manage bookings, fields, customers, payments, expenses and reports from their workspace.','Coordinating slot availability and booking updates safely under concurrent requests.
Maintaining tenant boundaries while giving owners, managers and platform administrators different capabilities.
Supporting both public venue discovery and detailed business operations within one product.','Built separate public, venue-owner, manager and platform-admin workflows.
Kept venue data tenant-scoped and protected privileged actions with role-based API checks.
Used database row locking around booking operations to guard against overlapping reservations.
Added venue listing and detail pages, slot and price views, booking requests, QR links, and operational tools including Excel reports and payment tracking.
Documented online SSLCommerz payment validation and manual transaction-reference payment flows.','personal','The repository documents email reminders; SMS and WhatsApp reminders are not implemented.
The live service depends on its configured third-party hosting and payment-provider accounts.','[]','[{"title": "Public discovery", "detail": "Search, filters, venue pages and maps"}, {"title": "Booking request", "detail": "Live slots, prices and status lookup"}, {"title": "Django REST API", "detail": "Authentication, tenancy and business rules"}, {"title": "Venue workspace", "detail": "Bookings, fields, customers and reports"}]','{}','Founder & Main Developer','TurfBari','[{"src": "img/projects/turfbari/homepage", "widths": [800, 1600], "w": 1600, "h": 900, "alt": "TurfBari public homepage for searching and discovering football turfs in Bangladesh", "caption": "Public discovery page: browse venues and begin a booking request."}]','["Public venue discovery with search, filters, location and map links", "Live slot and price information with account-free booking requests", "Tenant-scoped owner and manager workspaces with role-based access", "Booking, customer, payment, expense and Excel-report workflows", "Row-locked booking operations to help prevent conflicting reservations"]','',0,'','',NULL,NULL);
INSERT INTO "portfolio_project" VALUES(5,4,'meal-management','Bachelor Meal Management System','full-stack','Shared-housing meal and expense tracking, built end to end','A full-stack application for shared bachelor housing: meal tracking, shopping costs, automatic meal-rate calculation, per-resident balances, group administration, reporting and notifications.','Shared housing runs on informal meal and expense records kept in notebooks and chat threads — easy to dispute and painful to settle at the end of the month.','A MERN application: React with Vite and Tailwind on the front end, an Express API behind JWT authentication with bcrypt-hashed passwords, and MongoDB through Mongoose. Local development runs against MongoDB in Docker Compose.','Working application with a documented setup. Not yet deployed publicly.','React, Vite, Tailwind CSS, Node.js, Express, MongoDB, JWT, Docker','2026','built',0,0,0,'',1,'','','','personal','','[]','[]','{}','','Meal Management System','[]','[]','',0,'','',NULL,NULL);
INSERT INTO "portfolio_project" VALUES(6,5,'jersportss','Jersportss','web','A storefront for sportswear, designed and built end to end','A sportswear storefront built and launched end to end — product pages for individual kits, photography, promo video and a responsive layout, originally served from GitHub Pages.','A sportswear seller needed a real web presence to show kits properly, rather than social-media posts that scroll away.','Designed and built the whole site — page structure, styling, product photography and video — then deployed it.','Built and launched; the site is no longer live. The code remains in the repository.','HTML, CSS, JavaScript, GitHub Pages','2025','archived',0,0,0,'',1,'','','','personal','','[]','[]','{}','','Jersportss','[]','[]','',0,'','',NULL,NULL);
INSERT INTO "portfolio_project" VALUES(7,6,'design-marketing','Design & Digital Marketing Work','design','Visual identity and campaign work from before the move into ML','Graphics design and digital marketing work carried out after training at SR Dream IT — visual content produced in Photoshop and Illustrator, plus SEO and social media campaign work.','','','','Photoshop, Illustrator, SEO, Meta Ads','2023','archived',0,0,0,'',1,'','','','training','','[]','[]','{}','','Design & Marketing','[]','[]','',0,'','',NULL,NULL);
INSERT INTO "portfolio_projectlink" VALUES(17,0,'GitHub','https://github.com/NahiduzzamanDipu/PothPradarshak',1);
INSERT INTO "portfolio_projectlink" VALUES(18,0,'GitHub','https://github.com/NahiduzzamanDipu/CitizenCare',2);
INSERT INTO "portfolio_projectlink" VALUES(19,0,'GitHub','https://github.com/NahiduzzamanDipu/pos_system_odelltech',3);
INSERT INTO "portfolio_projectlink" VALUES(20,1,'pos.odelltech.com (staff login)','https://pos.odelltech.com',3);
INSERT INTO "portfolio_projectlink" VALUES(21,0,'Live site','https://turfbari.onrender.com/',4);
INSERT INTO "portfolio_projectlink" VALUES(22,1,'GitHub','https://github.com/NahiduzzamanDipu/turfbari',4);
INSERT INTO "portfolio_projectlink" VALUES(23,0,'GitHub','https://github.com/NahiduzzamanDipu/bachelor-meal-management-system',5);
INSERT INTO "portfolio_projectlink" VALUES(24,0,'GitHub','https://github.com/NahiduzzamanDipu/jersport.github.io',6);
INSERT INTO "portfolio_sitesettings" VALUES(1,'MD Nahiduzzaman Dipu','Dipu','ND','Building practical software with Python, Django & AI, and helping people find it.','Python · Django · Machine Learning','I''m MD Nahiduzzaman Dipu, an early-career software developer and Computer Science graduate in Bangladesh. I build web and backend projects with Python and Django, alongside applied machine-learning and computer-vision work.','I studied Computer Science and Engineering at Green University of Bangladesh. What kept me interested through the degree wasn''t any single subject — it was the moment a piece of software stops being an assignment and starts being something a person can actually use.

Python is where I''m most at home. As a Python/Django developer intern at O''dell Tech Ltd. I worked on a point-of-sale system built to a written business specification: role-based access, sales that run inside database transactions, and a test suite of 281 tests. That project taught me how much of backend work is about being correct every time — with money, with stock, with permissions.

Alongside the backend work I trained in machine learning and deep learning at Creative IT Institute, and I also founded and built TurfBari, a live turf-discovery and management platform that brings public booking together with owner and manager workspaces. My thesis, PothPradarshak, put machine learning into practice: I built and verified a dataset, trained a YOLO object detector, measured it honestly class by class, and wrapped it in a real-time application that gives spoken guidance in Bengali and English. CitizenCare, a public-safety platform with a YOLOv8 camera service, sits between the two worlds.

I''m looking for my first full-time role as a junior Python or Django developer, or a junior machine learning engineer — somewhere I can ship real features, learn from experienced engineers, and keep getting better at both.','["Junior Python Developer", "Junior Django Developer", "Junior Machine Learning Engineer", "AI Engineer", "Computer Vision Engineer", "Backend Developer"]',1,'Open to junior developer opportunities','I''m looking for junior Python, Django or machine learning roles, and entry-level AI work. I''m also open to suitable freelance projects and collaborations. Based in Bangladesh, I can work on-site, hybrid or remotely.','Bangladesh','mdnahiduzzamandipu@gmail.com','+8801717525858',0,'Asia/Dhaka (UTC+6)','MD Nahiduzzaman Dipu | Python & Django Web Developer','MD Nahiduzzaman Dipu is a Bangladesh-based CSE graduate and early-career Python/Django developer. Explore web software, machine-learning and computer-vision projects, internship and education. Open to junior roles and freelance work.','','','',1,0,'','["top", "pillars", "about", "skills", "work", "research", "experience", "education", "opportunities", "askband", "contact"]','2026-12-30 21:34:59.360482',NULL,NULL,NULL,NULL,'','#contact','Contact me','','','#work','View projects','#bc6c25',0,'','','#606c38',0,'light');
INSERT INTO "portfolio_skill" VALUES(77,0,'Python','working',11,'','');
INSERT INTO "portfolio_skill" VALUES(78,1,'Django','working',11,'','');
INSERT INTO "portfolio_skill" VALUES(79,2,'Django REST Framework','working',11,'DRF','');
INSERT INTO "portfolio_skill" VALUES(80,3,'REST APIs','working',11,'FastAPI, Flask, Express, Django','');
INSERT INTO "portfolio_skill" VALUES(81,4,'FastAPI','working',11,'','');
INSERT INTO "portfolio_skill" VALUES(82,5,'Flask','working',11,'','');
INSERT INTO "portfolio_skill" VALUES(83,6,'Authentication & RBAC','working',11,'JWT, Django','');
INSERT INTO "portfolio_skill" VALUES(84,7,'Node.js / Express','working',11,'Node.js, Express','');
INSERT INTO "portfolio_skill" VALUES(85,0,'Machine Learning','working',12,'PyTorch, Ultralytics YOLO11, YOLOv8','');
INSERT INTO "portfolio_skill" VALUES(86,1,'Deep Learning','working',12,'PyTorch, Ultralytics YOLO11, YOLOv8','');
INSERT INTO "portfolio_skill" VALUES(87,2,'Computer Vision','working',12,'Ultralytics YOLO11, YOLOv8, YOLO-World','');
INSERT INTO "portfolio_skill" VALUES(88,3,'PyTorch','working',12,'','');
INSERT INTO "portfolio_skill" VALUES(89,4,'TensorFlow','working',12,'','');
INSERT INTO "portfolio_skill" VALUES(90,5,'Scikit-learn','working',12,'','');
INSERT INTO "portfolio_skill" VALUES(91,6,'YOLO object detection','working',12,'Ultralytics YOLO11, YOLOv8, YOLO-World','');
INSERT INTO "portfolio_skill" VALUES(92,7,'NumPy','working',12,'','');
INSERT INTO "portfolio_skill" VALUES(93,8,'Pandas','working',12,'','');
INSERT INTO "portfolio_skill" VALUES(94,9,'GPU training (CUDA)','working',12,'CUDA','');
INSERT INTO "portfolio_skill" VALUES(95,0,'SEO','working',13,'','');
INSERT INTO "portfolio_skill" VALUES(96,1,'Social media marketing','working',13,'','');
INSERT INTO "portfolio_skill" VALUES(97,2,'Meta Ads','working',13,'','');
INSERT INTO "portfolio_skill" VALUES(98,3,'Adobe Photoshop','working',13,'Photoshop','');
INSERT INTO "portfolio_skill" VALUES(99,4,'Adobe Illustrator','working',13,'Illustrator','');
INSERT INTO "portfolio_skill" VALUES(100,0,'HTML','working',14,'','');
INSERT INTO "portfolio_skill" VALUES(101,1,'CSS','working',14,'Tailwind CSS','');
INSERT INTO "portfolio_skill" VALUES(102,2,'JavaScript','working',14,'Node.js, React','');
INSERT INTO "portfolio_skill" VALUES(103,3,'React','working',14,'','');
INSERT INTO "portfolio_skill" VALUES(104,4,'TypeScript','working',14,'','');
INSERT INTO "portfolio_skill" VALUES(105,0,'Git','working',15,'','');
INSERT INTO "portfolio_skill" VALUES(106,1,'GitHub','working',15,'GitHub Pages','');
INSERT INTO "portfolio_skill" VALUES(107,2,'SQL','working',15,'MySQL, SQLite','');
INSERT INTO "portfolio_skill" VALUES(108,3,'MySQL','working',15,'','');
INSERT INTO "portfolio_skill" VALUES(109,4,'SQLite','working',15,'','');
INSERT INTO "portfolio_skill" VALUES(110,5,'MongoDB','working',15,'','');
INSERT INTO "portfolio_skill" VALUES(111,6,'Docker','working',15,'','');
INSERT INTO "portfolio_skill" VALUES(112,7,'Jupyter Notebook','working',15,'','');
INSERT INTO "portfolio_skill" VALUES(113,8,'Celery','working',15,'','');
INSERT INTO "portfolio_skill" VALUES(114,9,'Redis','working',15,'','');
INSERT INTO "portfolio_skillgroup" VALUES(11,0,'backend','Backend','Python first — Django for complete applications, FastAPI and Flask for model services.');
INSERT INTO "portfolio_skillgroup" VALUES(12,1,'ml','Machine Learning','Training, evaluating and serving models — computer vision most of all.');
INSERT INTO "portfolio_skillgroup" VALUES(13,2,'marketing','Digital Marketing','Getting the right people to a product: search, social and the visuals that carry it.');
INSERT INTO "portfolio_skillgroup" VALUES(14,3,'frontend','Frontend','Enough front end to ship a complete product, not just an API.');
INSERT INTO "portfolio_skillgroup" VALUES(15,4,'tools','Tools & Databases','The workflow and storage around the code.');
INSERT INTO "portfolio_sociallink" VALUES(1,0,'GitHub','NahiduzzamanDipu','https://github.com/NahiduzzamanDipu','Source code for PothPradarshak, CitizenCare, the POS system and more.',1,1);
INSERT INTO "portfolio_sociallink" VALUES(2,1,'LinkedIn','in/mdnahiduzzamandipu','https://linkedin.com/in/mdnahiduzzamandipu/','Professional profile, experience and updates.',1,1);
INSERT INTO "portfolio_sociallink" VALUES(3,2,'Kaggle','nahiduzzamandipu','https://kaggle.com/nahiduzzamandipu','Machine learning notebooks and datasets.',1,1);
CREATE UNIQUE INDEX "auth_group_permissions_group_id_permission_id_0cd325b0_uniq" ON "auth_group_permissions" ("group_id", "permission_id");
CREATE INDEX "auth_group_permissions_group_id_b120cbf9" ON "auth_group_permissions" ("group_id");
CREATE INDEX "auth_group_permissions_permission_id_84c5c92e" ON "auth_group_permissions" ("permission_id");
CREATE UNIQUE INDEX "auth_user_groups_user_id_group_id_94350c0c_uniq" ON "auth_user_groups" ("user_id", "group_id");
CREATE INDEX "auth_user_groups_user_id_6a12ed8b" ON "auth_user_groups" ("user_id");
CREATE INDEX "auth_user_groups_group_id_97559544" ON "auth_user_groups" ("group_id");
CREATE UNIQUE INDEX "auth_user_user_permissions_user_id_permission_id_14a6b632_uniq" ON "auth_user_user_permissions" ("user_id", "permission_id");
CREATE INDEX "auth_user_user_permissions_user_id_a95ead1b" ON "auth_user_user_permissions" ("user_id");
CREATE INDEX "auth_user_user_permissions_permission_id_1fbb5f2c" ON "auth_user_user_permissions" ("permission_id");
CREATE INDEX "django_admin_log_content_type_id_c4bce8eb" ON "django_admin_log" ("content_type_id");
CREATE INDEX "django_admin_log_user_id_c564eba6" ON "django_admin_log" ("user_id");
CREATE UNIQUE INDEX "django_content_type_app_label_model_76bd3d3b_uniq" ON "django_content_type" ("app_label", "model");
CREATE UNIQUE INDEX "auth_permission_content_type_id_codename_01ab375a_uniq" ON "auth_permission" ("content_type_id", "codename");
CREATE INDEX "auth_permission_content_type_id_2f476e4b" ON "auth_permission" ("content_type_id");
CREATE INDEX "portfolio_projectlink_project_id_3ccbdc18" ON "portfolio_projectlink" ("project_id");
CREATE INDEX "portfolio_careeropportunity_project_slug_38b55e94" ON "portfolio_careeropportunity" ("project_slug");
CREATE INDEX "portfolio_portfoliopillar_project_slug_198c5aa6" ON "portfolio_portfoliopillar" ("project_slug");
CREATE INDEX "portfolio_adminloginevent_user_id_f520a370" ON "portfolio_adminloginevent" ("user_id");
CREATE INDEX "portfolio_adminotpchallenge_user_id_3df31d41" ON "portfolio_adminotpchallenge" ("user_id");
CREATE INDEX "portfolio_cmsauditlog_user_id_cef0c0b2" ON "portfolio_cmsauditlog" ("user_id");
CREATE INDEX "portfolio_pageseo_social_image_id_ae315e88" ON "portfolio_pageseo" ("social_image_id");
CREATE UNIQUE INDEX "portfolio_projectimage_project_id_asset_id_719d0f7e_uniq" ON "portfolio_projectimage" ("project_id", "asset_id");
CREATE INDEX "portfolio_projectimage_asset_id_d00263ab" ON "portfolio_projectimage" ("asset_id");
CREATE INDEX "portfolio_projectimage_project_id_9276d60f" ON "portfolio_projectimage" ("project_id");
CREATE INDEX "portfolio_experience_logo_id_a7f80cd8" ON "portfolio_experience" ("logo_id");
CREATE INDEX "portfolio_experience_project_id_ad7ddbf3" ON "portfolio_experience" ("project_id");
CREATE INDEX "portfolio_navigationitem_section_id_ebe18eb8" ON "portfolio_navigationitem" ("section_id");
CREATE INDEX "portfolio_blogpost_category_id_ac329b0b" ON "portfolio_blogpost" ("category_id");
CREATE INDEX "portfolio_blogpost_cover_id_d167a261" ON "portfolio_blogpost" ("cover_id");
CREATE UNIQUE INDEX "portfolio_blogpost_tags_blogpost_id_blogtag_id_2f936679_uniq" ON "portfolio_blogpost_tags" ("blogpost_id", "blogtag_id");
CREATE INDEX "portfolio_blogpost_tags_blogpost_id_4ad183b0" ON "portfolio_blogpost_tags" ("blogpost_id");
CREATE INDEX "portfolio_blogpost_tags_blogtag_id_c92893c7" ON "portfolio_blogpost_tags" ("blogtag_id");
CREATE UNIQUE INDEX "portfolio_contentrevision_model_name_object_id_version_c96938cf_uniq" ON "portfolio_contentrevision" ("model_name", "object_id", "version");
CREATE INDEX "portfolio_contentrevision_user_id_2956a3dd" ON "portfolio_contentrevision" ("user_id");
CREATE INDEX "portfolio_skill_group_id_719dc5b2" ON "portfolio_skill" ("group_id");
CREATE INDEX "portfolio_sitesettings_default_social_image_id_cc32b34a" ON "portfolio_sitesettings" ("default_social_image_id");
CREATE INDEX "portfolio_sitesettings_favicon_image_id_7c2397be" ON "portfolio_sitesettings" ("favicon_image_id");
CREATE INDEX "portfolio_sitesettings_logo_image_id_90e8a3bf" ON "portfolio_sitesettings" ("logo_image_id");
CREATE INDEX "portfolio_sitesettings_profile_image_id_2659ffad" ON "portfolio_sitesettings" ("profile_image_id");
