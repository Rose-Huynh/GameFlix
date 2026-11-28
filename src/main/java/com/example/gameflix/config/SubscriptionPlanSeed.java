package com.example.gameflix.config;

import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.jdbc.core.JdbcTemplate;

@Configuration
public class SubscriptionPlanSeed {
    @Bean
    ApplicationRunner seedSubscriptionPlans(JdbcTemplate jdbc) {
        return args -> jdbc.update("""
                insert into subscription_plans
                    (id, name, description, monthly_price, benefits, available, display_order)
                values
                    ('basic', 'Basic', 'Start with the essentials.', 7.99,
                     concat_ws(char(10), 'Access to the standard game library', 'Play on one device',
                               'Save up to 10 favorite games', 'Email support'), true, 1),
                    ('standard', 'Standard', 'More games and flexibility.', 12.99,
                     concat_ws(char(10), 'Full game library access', 'Play on up to three devices',
                               'Unlimited favorites', 'Priority support'), true, 2),
                    ('premium', 'Premium', 'The complete proposed offering.', 16.99,
                     concat_ws(char(10), 'Early access to new releases', 'Play on up to five devices',
                               'Cloud save and synchronization', '24/7 priority support'), true, 3)
                on duplicate key update id = subscription_plans.id
                """);
    }
}
