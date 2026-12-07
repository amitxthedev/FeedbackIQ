package com.feedbackiq.config;

import com.feedbackiq.domain.Role;
import com.feedbackiq.domain.enums.RoleName;
import com.feedbackiq.repository.RoleRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.Locale;

/**
 * Ensures the two built-in roles always exist, independently of the demo seeder.
 * Registration and administration rely on these rows, so they must be present on
 * a clean database even when DEMO_SEED=false.
 */
@Component
@Order(0)
public class RoleInitializer implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(RoleInitializer.class);

    private final RoleRepository roleRepository;

    public RoleInitializer(RoleRepository roleRepository) {
        this.roleRepository = roleRepository;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        ensure(RoleName.ADMIN, "Full system administrator");
        ensure(RoleName.PRODUCT_MANAGER, "Owns products and analyses feedback");
    }

    private void ensure(RoleName name, String description) {
        if (roleRepository.findByName(name).isEmpty()) {
            roleRepository.save(new Role(name, description));
            log.info("Created built-in role {}", name.name().toLowerCase(Locale.ROOT));
        }
    }
}
