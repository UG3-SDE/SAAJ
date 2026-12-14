
# Build the React frontend
FROM node:24-bookworm-slim AS frontend
WORKDIR /app/frontend

COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# Build the Spring Boot backend
FROM maven:3.9-eclipse-temurin-21 AS backend
WORKDIR /app

COPY pom.xml .
COPY src ./src
COPY --from=frontend /app/frontend/dist ./frontend/dist

RUN mvn clean package -DskipTests

# Run UKH Connect
FROM eclipse-temurin:21-jre
WORKDIR /app

COPY --from=backend /app/target/ukh-connect-0.1.0-SNAPSHOT.jar app.jar

ENV SERVER_PORT=10000
EXPOSE 10000

ENTRYPOINT ["java", "-Xmx256m", "-jar", "app.jar"]
