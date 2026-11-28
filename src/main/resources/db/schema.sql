-- Reference schema for new databases. Hibernate applies additive changes on startup.
CREATE TABLE users (
    id INT NOT NULL AUTO_INCREMENT,
    user_name VARCHAR(255) NULL,
    username VARCHAR(30) NULL,
    first_name VARCHAR(80) NULL,
    last_name VARCHAR(80) NULL,
    date_of_birth DATE NULL,
    country VARCHAR(80) NULL,
    avatar MEDIUMTEXT NULL,
    biography VARCHAR(500) NULL,
    preferred_platforms VARCHAR(255) NULL,
    favorite_genres VARCHAR(255) NULL,
    account_role VARCHAR(16) NOT NULL DEFAULT 'USER',
    suspended BOOLEAN NOT NULL DEFAULT FALSE,
    auth_version BIGINT NOT NULL DEFAULT 0,
    created_at DATETIME(6) NULL,
    terms_accepted_at DATETIME(6) NULL,
    email VARCHAR(255) NOT NULL,
    password VARCHAR(255) NOT NULL COMMENT 'Adaptive password hash only',
    PRIMARY KEY (id),
    CONSTRAINT uk_users_email UNIQUE (email),
    CONSTRAINT uk_users_username UNIQUE (username)
);

CREATE TABLE games (
    id INT NOT NULL AUTO_INCREMENT,
    title VARCHAR(255) NOT NULL,
    genre VARCHAR(32) NOT NULL,
    description VARCHAR(4000) NOT NULL,
    cover_url VARCHAR(2048) NULL,
    banner_url VARCHAR(2048) NULL,
    added_at DATETIME(6) NOT NULL,
    popularity INT NOT NULL,
    featured BOOLEAN NOT NULL,
    available BOOLEAN NOT NULL DEFAULT TRUE,
    release_date DATE NULL,
    PRIMARY KEY (id)
);

CREATE TABLE favorites (
    id INT NOT NULL AUTO_INCREMENT,
    user_id INT NOT NULL,
    game_id INT NOT NULL,
    PRIMARY KEY (id),
    CONSTRAINT uk_favorites_user_game UNIQUE (user_id, game_id),
    CONSTRAINT fk_favorites_user FOREIGN KEY (user_id) REFERENCES users(id),
    CONSTRAINT fk_favorites_game FOREIGN KEY (game_id) REFERENCES games(id)
);

CREATE TABLE game_platforms (
    game_id INT NOT NULL,
    platform VARCHAR(40) NOT NULL,
    CONSTRAINT uk_game_platforms UNIQUE (game_id, platform),
    CONSTRAINT fk_game_platforms_game FOREIGN KEY (game_id) REFERENCES games(id)
);

CREATE TABLE subscription_plans (
    id VARCHAR(20) NOT NULL PRIMARY KEY,
    name VARCHAR(60) NOT NULL,
    description VARCHAR(255) NOT NULL,
    monthly_price DECIMAL(8,2) NOT NULL,
    benefits VARCHAR(1000) NOT NULL,
    available BOOLEAN NOT NULL,
    display_order INT NOT NULL
);

CREATE TABLE user_subscriptions (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    plan_id VARCHAR(20) NOT NULL,
    active_user_id INT NULL,
    status ENUM('ACTIVE', 'CANCELED', 'EXPIRED') NOT NULL,
    monthly_price DECIMAL(8,2) NOT NULL,
    plan_name VARCHAR(60) NULL,
    plan_description VARCHAR(255) NULL,
    plan_benefits VARCHAR(1000) NULL,
    start_date DATE NOT NULL,
    next_billing_date DATE NOT NULL,
    end_date DATE NULL,
    canceled_at DATETIME(6) NULL,
    cancellation_reason VARCHAR(500) NULL,
    created_at DATETIME(6) NOT NULL,
    updated_at DATETIME(6) NOT NULL,
    INDEX idx_subscriptions_user_history (user_id, id),
    CONSTRAINT fk_subscriptions_user FOREIGN KEY (user_id) REFERENCES users(id),
    CONSTRAINT fk_subscriptions_plan FOREIGN KEY (plan_id) REFERENCES subscription_plans(id),
    CONSTRAINT uk_subscriptions_active_user UNIQUE (active_user_id),
    CONSTRAINT ck_subscriptions_active_user CHECK (
        (status = 'ACTIVE' AND active_user_id IS NOT NULL AND active_user_id = user_id)
        OR (status <> 'ACTIVE' AND active_user_id IS NULL)
    )
);

CREATE TABLE support_tickets (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    customer_id INT NOT NULL,
    assigned_id INT NULL,
    game_id INT NULL,
    subject VARCHAR(160) NOT NULL,
    category ENUM('ACCOUNT','SUBSCRIPTION','TECHNICAL','CATALOG','LOGIN','GENERAL','OTHER') NOT NULL,
    description VARCHAR(6000) NOT NULL,
    additional_info VARCHAR(2000) NULL,
    priority ENUM('LOW','NORMAL','HIGH','URGENT') NOT NULL,
    status ENUM('OPEN','IN_PROGRESS','AWAITING_CUSTOMER','RESOLVED','CLOSED') NOT NULL,
    created_at DATETIME(6) NOT NULL,
    updated_at DATETIME(6) NOT NULL,
    resolved_at DATETIME(6) NULL,
    closed_at DATETIME(6) NULL,
    INDEX idx_tickets_customer_updated (customer_id, updated_at),
    CONSTRAINT fk_ticket_customer FOREIGN KEY (customer_id) REFERENCES users(id),
    CONSTRAINT fk_ticket_staff FOREIGN KEY (assigned_id) REFERENCES users(id),
    CONSTRAINT fk_ticket_game FOREIGN KEY (game_id) REFERENCES games(id)
);

CREATE TABLE ticket_events (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    ticket_id BIGINT NOT NULL,
    sender_id INT NOT NULL,
    sender_role ENUM('CUSTOMER','SUPPORT') NOT NULL,
    content VARCHAR(6000) NULL,
    previous_status ENUM('OPEN','IN_PROGRESS','AWAITING_CUSTOMER','RESOLVED','CLOSED') NULL,
    new_status ENUM('OPEN','IN_PROGRESS','AWAITING_CUSTOMER','RESOLVED','CLOSED') NULL,
    created_at DATETIME(6) NOT NULL,
    INDEX idx_ticket_events_ticket (ticket_id, id),
    CONSTRAINT fk_event_ticket FOREIGN KEY (ticket_id) REFERENCES support_tickets(id),
    CONSTRAINT fk_event_sender FOREIGN KEY (sender_id) REFERENCES users(id)
);

CREATE TABLE feature_settings (
    feature_key VARCHAR(32) NOT NULL PRIMARY KEY,
    enabled BOOLEAN NOT NULL,
    updated_by INT NULL,
    updated_at DATETIME(6) NOT NULL,
    CONSTRAINT fk_feature_admin FOREIGN KEY (updated_by) REFERENCES users(id)
);

CREATE TABLE admin_activity (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    admin_id INT NOT NULL,
    action VARCHAR(40) NOT NULL,
    entity_type VARCHAR(30) NOT NULL,
    entity_id VARCHAR(40) NOT NULL,
    details VARCHAR(255) NOT NULL,
    created_at DATETIME(6) NOT NULL,
    INDEX idx_activity_entity (entity_type, entity_id, id),
    CONSTRAINT fk_activity_admin FOREIGN KEY (admin_id) REFERENCES users(id)
);

CREATE TABLE admin_initialization (
    id INT NOT NULL PRIMARY KEY,
    completed_at DATETIME(6) NULL
);
