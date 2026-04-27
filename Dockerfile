# Use Node.js as the base image
FROM node:20-slim

# Set the working directory
WORKDIR /app

# Copy the root package.json and install server dependencies
COPY package*.json ./
RUN npm install

# Copy the server code
COPY . .

# Move to the client directory, install dependencies and build the frontend
WORKDIR /app/client
COPY client/package*.json ./
RUN npm install
RUN npm run build

# Go back to the root directory
WORKDIR /app

# Expose the port (Hugging Face uses 7860 by default, but our server handles process.env.PORT)
EXPOSE 7860

# Set environment variables (these should be set in Hugging Face UI as secrets, but we define defaults)
ENV PORT=7860
ENV NODE_ENV=production

# Start the application
CMD ["node", "server.js"]
