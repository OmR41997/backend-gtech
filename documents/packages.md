# To minimal package installation 
npm ci --include=dev && npm run build

# Then run command
npm run start:prod

# To use config
npm install @nestjs/config

# To Use MongoDB 
npm i @nestjs/mongoose mongoose

# To user swagger
npm install -D @nestjs/swagger

# For NestJS JWT authentication, install these packages:
npm install @nestjs/jwt @nestjs/passport passport passport-jwt

# Install TypeScript types as dev dependencies:
npm install -D @types/passport-jwt

# Optional (if using bcrypt for password hashing):
npm install bcrypt
npm install -D @types/bcrypt

# Package purpose Authentication:
- @nestjs/jwt – Generate and verify JWT tokens.
- @nestjs/passport – Passport integration with NestJS.
- passport – Authentication middleware.
- passport-jwt – JWT authentication strategy.
- @types/passport-jwt – TypeScript definitions.

# Upgrading packages
npm i -D @nestjs/cli@latest @nestjs/schematics@latest typescript@^6