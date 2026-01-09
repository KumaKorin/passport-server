## MIAOMC PASSPORT SERVER

MIAOMC Passport Server is a backend service designed to handle user authentication and verification for the MIAOMC platform. It provides secure endpoints for managing user credentials, verifying identities, and ensuring data integrity.

## CURRENT STATUS

This project is currently functional basically, the core features are already implemented. However, it is still under active development, and we are continuously working on adding new features, improving performance, and fixing bugs.

### HOW TO USE

1. **Installation**:
    - Clone the repository to your local machine.
    - Navigate to the project directory and run `npm install` to install all dependencies.
    - Use `npx prisma generate` to set up the database client.
2. **Configuration**:
    - Create a `.env` file in the root directory and configure the necessary environment variables as per the `.env.example` file.
3. **Running the Server**:
    - Use `npm start` to launch the server. The server will listen on the port specified in the `.env` file.
4. **API Documentation**:
    - Refer to the `docs` folder for detailed API documentation and usage examples.
