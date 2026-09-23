package blue_green_deployment;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class BlueGreenDeploymentApplication {

    public static void main(String[] args) {
        SpringApplication.run(
                BlueGreenDeploymentApplication.class,
                args
        );
    }
}