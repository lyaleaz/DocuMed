# DocuMed - Medical Document Management System

**DocuMed** (המערכת המקצועית לניהול מסמכים רפואיים) is a professional medical document management system that enables patients to upload, manage, and share medical documents with clinics. The system provides role-based access control for patients, clinics, and administrators.

## Features

### For Patients
- **User Registration & Authentication**: Secure signup and login system
- **Document Upload**: Upload medical documents (PDF, images) with automatic OCR processing
- **Document Management**: View, organize, and manage personal medical documents
- **Clinic Sharing**: Share documents with multiple clinics
- **Join Clinics**: Request to join clinic networks

### For Clinics & Administrators
- **Document Viewing**: View all documents shared by patients
- **Patient Management**: Access patient information and their shared documents
- **Document Download**: Download shared medical documents
- **Document Acceptance**: Accept or review shared documents with categorization

### Technical Features
- **OCR Processing**: Automatic text extraction from documents using Tesseract.js
- **PDF Support**: Full PDF document processing with PDF.js
- **Role-Based Access Control**: Secure access based on user roles (patient, clinic, admin)
- **Row-Level Security**: Database-level security policies using Supabase RLS
- **Storage Management**: Secure file storage with Supabase Storage
- **RTL Support**: Full Hebrew language support with right-to-left layout

## Tech Stack

- **Frontend**: React 19 + TypeScript
- **Build Tool**: Vite 7
- **Backend**: Supabase (PostgreSQL, Authentication, Storage)
- **OCR**: Tesseract.js
- **PDF Processing**: PDF.js
- **Testing**: Vitest + React Testing Library
- **Containerization**: Docker
- **CI/CD**: Jenkins
- **Language**: Hebrew (RTL)

## Prerequisites

Before you begin, ensure you have the following installed:

- **Node.js** (v18 or higher) - [Download](https://nodejs.org/)
- **npm** (comes with Node.js) or **yarn**
- **Docker** (optional, for containerized deployment)
- **Supabase Account** - [Sign up](https://supabase.com/)

## Quick Start

### 1. Clone the Repository

```bash
git clone <repository-url>
cd bs-aspm-2025-team5
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Environment Variables

Create a `.env` file in the root directory:

```env
VITE_SUPABASE_URL=your_supabase_project_url
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
```

You can find these values in your Supabase project settings:
- Go to **Settings** → **API**
- Copy the **Project URL** and **anon/public key**

### 4. Database Setup

Follow the comprehensive setup guide in [`SUPABASE_SETUP_STEPS.md`](./SUPABASE_SETUP_STEPS.md) or use the quick steps below:

#### Quick Database Setup:

1. **Create Storage Bucket**:
   - Go to Supabase Dashboard → Storage
   - Create a new bucket named `documents` (private bucket, 50MB limit)

2. **Run Migrations**:
   - Go to Supabase Dashboard → SQL Editor
   - Run the migration files in order from `supabase/migrations/`:
     - `001_create_documents_table.sql`
     - `002_create_storage_bucket.sql`
     - `003_alter_documents_table.sql`
     - `004_create_user_clinics_table.sql`
     - `005_create_document_clinics_table.sql`
     - `006_add_accepted_at_to_document_clinics.sql`
     - `007_remove_summary_category_columns.sql`
     - `008_add_category_summary_to_document_clinics.sql`

3. **Set Up RLS Policies**:
   - Run the SQL scripts from the `sql/` directory or follow [`SUPABASE_SETUP_STEPS.md`](./SUPABASE_SETUP_STEPS.md)

### 5. Run the Application

#### Development Mode

```bash
npm run dev
```

The application will be available at `http://localhost:5173`

#### Production Build

```bash
npm run build
npm run preview
```

## Docker Deployment

### Dockerfile Overview

The project uses a multi-stage Docker build process:
- **Build Stage**: Uses `node:24.12.0` to install dependencies and build the application
- **Production Stage**: Uses `node:24.12.0-alpine` for a smaller image size
- **Security**: Runs as non-root user (`nodejs`) for enhanced security

### Build Docker Image

```bash
docker build -t documed-app .
```

### Run Docker Container

```bash
docker run -p 4173:4173 \
  -e VITE_SUPABASE_URL=your_supabase_url \
  -e VITE_SUPABASE_ANON_KEY=your_anon_key \
  documed-app
```

The application will be available at `http://localhost:4173`

### Docker Compose

Create a `docker-compose.yml`:

```yaml
version: '3.8'
services:
  app:
    build: .
    ports:
      - "4173:4173"
    environment:
      - VITE_SUPABASE_URL=${VITE_SUPABASE_URL}
      - VITE_SUPABASE_ANON_KEY=${VITE_SUPABASE_ANON_KEY}
    restart: unless-stopped
```

Run with:
```bash
docker-compose up
```

### Docker Image Details

- **Base Image**: Node.js 24.12.0 (Alpine Linux for production)
- **Port**: 4173 (Vite preview server)
- **User**: Runs as non-root user (`nodejs:nodejs`)
- **Build Process**: Multi-stage build for optimized image size
- **Dependencies**: Production dependencies only in final image

## Jenkins CI/CD Pipeline

### Overview

Jenkins provides continuous integration and deployment for the DocuMed application. The pipeline automates testing, building, and deploying Docker containers.

### Prerequisites

- **Jenkins Server** installed and running
- **Docker** installed on Jenkins server
- **Git** plugin configured in Jenkins
- **Docker Pipeline** plugin installed
- **Node.js** plugin installed (optional, for local builds)

### Jenkinsfile

Create a `Jenkinsfile` in the root directory:

```groovy
pipeline {
    agent any
    
    environment {
        DOCKER_IMAGE = 'documed-app'
        DOCKER_TAG = "${env.BUILD_NUMBER}"
        REGISTRY = 'your-docker-registry' // Optional: Docker registry URL
    }
    
    stages {
        stage('Checkout') {
            steps {
                checkout scm
            }
        }
        
        stage('Install Dependencies') {
            steps {
                sh 'npm ci'
            }
        }
        
        stage('Lint') {
            steps {
                sh 'npm run lint'
            }
        }
        
        stage('Test') {
            steps {
                sh 'npm test -- --run'
            }
            post {
                always {
                    publishTestResults testResultsPattern: 'test-results.xml'
                    publishCoverage adapters: [coberturaAdapter('coverage/cobertura-coverage.xml')]
                }
            }
        }
        
        stage('Build') {
            steps {
                sh 'npm run build'
            }
        }
        
        stage('Build Docker Image') {
            steps {
                script {
                    docker.build("${DOCKER_IMAGE}:${DOCKER_TAG}")
                    docker.build("${DOCKER_IMAGE}:latest")
                }
            }
        }
        
        stage('Push Docker Image') {
            when {
                branch 'main' // Only push on main branch
            }
            steps {
                script {
                    docker.withRegistry("https://${REGISTRY}", 'docker-credentials') {
                        docker.image("${DOCKER_IMAGE}:${DOCKER_TAG}").push()
                        docker.image("${DOCKER_IMAGE}:latest").push()
                    }
                }
            }
        }
        
        stage('Deploy') {
            when {
                branch 'main'
            }
            steps {
                script {
                    sh '''
                        docker stop documed-app || true
                        docker rm documed-app || true
                        docker run -d \
                            --name documed-app \
                            -p 4173:4173 \
                            -e VITE_SUPABASE_URL=${VITE_SUPABASE_URL} \
                            -e VITE_SUPABASE_ANON_KEY=${VITE_SUPABASE_ANON_KEY} \
                            --restart unless-stopped \
                            ${DOCKER_IMAGE}:${DOCKER_TAG}
                    '''
                }
            }
        }
    }
    
    post {
        success {
            echo 'Pipeline succeeded!'
        }
        failure {
            echo 'Pipeline failed!'
        }
        always {
            cleanWs()
        }
    }
}
```

### Jenkins Pipeline Setup

1. **Create New Pipeline Job**:
   - Go to Jenkins Dashboard → New Item
   - Enter job name (e.g., `documed-ci-cd`)
   - Select "Pipeline" → OK

2. **Configure Pipeline**:
   - **Pipeline Definition**: Pipeline script from SCM
   - **SCM**: Git
   - **Repository URL**: Your Git repository URL
   - **Credentials**: Add Git credentials if needed
   - **Branch Specifier**: `*/main` or `*/master`
   - **Script Path**: `Jenkinsfile`

3. **Configure Environment Variables**:
   - Go to "Configure" → "Build Environment"
   - Add environment variables:
     - `VITE_SUPABASE_URL`: Your Supabase project URL
     - `VITE_SUPABASE_ANON_KEY`: Your Supabase anon key
   - Or use Jenkins Credentials for sensitive data

4. **Docker Configuration**:
   - Ensure Jenkins user has Docker permissions:
     ```bash
     sudo usermod -aG docker jenkins
     sudo systemctl restart jenkins
     ```

### Pipeline Stages

1. **Checkout**: Clones the repository
2. **Install Dependencies**: Runs `npm ci` for clean install
3. **Lint**: Runs ESLint to check code quality
4. **Test**: Runs test suite with coverage
5. **Build**: Builds the production bundle
6. **Build Docker Image**: Creates Docker image with build number tag
7. **Push Docker Image**: Pushes to registry (main branch only)
8. **Deploy**: Deploys container to server (main branch only)

### Manual Pipeline Execution

To manually trigger the pipeline:
- Go to Jenkins Dashboard → Select your pipeline job
- Click "Build Now"

### Pipeline Notifications

Configure email or Slack notifications:
- Go to "Configure" → "Post-build Actions"
- Add "Email Notification" or "Slack Notification" plugin

### Troubleshooting Jenkins

**Issue**: Docker command not found
- **Solution**: Ensure Docker is installed and Jenkins user has permissions

**Issue**: Tests failing
- **Solution**: Check test output in Jenkins console, verify environment variables

**Issue**: Build fails
- **Solution**: Check Node.js version compatibility, verify all dependencies are in package.json

**Issue**: Docker image push fails
- **Solution**: Verify Docker registry credentials are configured correctly

## Testing

### Run Tests

```bash
# Run all tests
npm test

# Run tests with UI
npm run test:ui

# Run tests with coverage
npm run test:coverage
```

### Test Structure

Tests are located alongside source files in `__tests__` directories:
- Component tests: `src/**/__tests__/*.test.tsx`
- Service tests: `src/services/__tests__/*.test.ts`
- Page tests: `src/pages/__tests__/*.test.tsx`

## Project Structure

```
bs-aspm-2025-team5/
├── src/
│   ├── assets/           # Static assets and components
│   │   ├── components/   # Reusable components (LoginForm, RegistrationForm)
│   │   └── logo.jpeg     # Application logo
│   ├── pages/            # Main application pages
│   │   ├── HomePage.tsx  # Patient homepage
│   │   ├── AdminHomePage.tsx  # Clinic/Admin homepage
│   │   ├── JoinClinicPage.tsx # Clinic joining page
│   │   └── UploadPage.tsx     # Document upload page
│   ├── services/         # Business logic services
│   │   └── documentAnalysis.ts  # OCR and document processing
│   ├── types/            # TypeScript type definitions
│   ├── supabaseClient.ts # Supabase client configuration
│   ├── App.tsx           # Main application component
│   └── main.tsx          # Application entry point
├── supabase/
│   ├── migrations/       # Database migration files
│   └── config.toml      # Supabase configuration
├── sql/                  # Additional SQL scripts
├── public/               # Public static files
├── Dockerfile            # Docker configuration
├── Jenkinsfile           # Jenkins CI/CD pipeline (optional)
├── package.json          # Dependencies and scripts
└── vite.config.ts        # Vite configuration
```

## Security Features

- **Row-Level Security (RLS)**: Database-level access control
- **Storage Policies**: Secure file access policies
- **Authentication**: Supabase Auth with secure password handling
- **Role-Based Access**: Patient, Clinic, and Admin role separation
- **Non-Root Docker User**: Container runs as non-root user for security

## Additional Documentation

- [`SUPABASE_SETUP_STEPS.md`](./SUPABASE_SETUP_STEPS.md) - Detailed Supabase setup guide
- [`SETUP_CLINIC_DOCUMENT_VIEWING.md`](./SETUP_CLINIC_DOCUMENT_VIEWING.md) - Clinic document viewing setup
- [`DOCUMENT_ACCEPTANCE_FEATURE.md`](./DOCUMENT_ACCEPTANCE_FEATURE.md) - Document acceptance feature documentation
- [`STORAGE_SETUP.md`](./STORAGE_SETUP.md) - Storage configuration guide
- [`DATABASE_MIGRATION.md`](./DATABASE_MIGRATION.md) - Database migration guide

## Available Scripts

- `npm run dev` - Start development server
- `npm run build` - Build for production
- `npm run preview` - Preview production build
- `npm run lint` - Run ESLint
- `npm test` - Run tests
- `npm run test:ui` - Run tests with UI
- `npm run test:coverage` - Run tests with coverage report

## 🤝 Contributing

This is a team project for Advanced Software Project Management course (BS-ASPM-2025 Team 5).

### Development Guidelines

- Follow TypeScript best practices
- Write tests for new features
- Maintain RTL (right-to-left) layout for Hebrew UI
- Follow existing code structure and patterns
- Update documentation for new features

## License

This project is part of an academic course assignment.

## Team

**BS-ASPM-2025 Team 5**

## Troubleshooting

### Common Issues

**Issue**: Cannot connect to Supabase
- **Solution**: Verify `.env` file has correct `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`

**Issue**: Documents not uploading
- **Solution**: Check storage bucket exists and RLS policies are configured (see [`SUPABASE_SETUP_STEPS.md`](./SUPABASE_SETUP_STEPS.md))

**Issue**: Clinic cannot see shared documents
- **Solution**: Verify `document_clinics` table exists and RLS policies allow clinic access

**Issue**: OCR not working
- **Solution**: Ensure Tesseract.js worker files are accessible (check browser console for errors)

### Getting Help

1. Check the documentation files in the root directory
2. Review Supabase dashboard for database/storage issues
3. Check browser console for frontend errors
4. Review test files for usage examples

## Version

Current Version: `0.0.0`

---

**Note**: This application is designed for Hebrew-speaking users with RTL (right-to-left) layout support.
