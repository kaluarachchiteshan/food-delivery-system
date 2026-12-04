pipeline {

    agent {
        label 'rootless-docker'
    }

    options {
        timestamps()
        disableConcurrentBuilds()
        timeout(time: 30, unit: 'MINUTES')
        buildDiscarder(logRotator(numToKeepStr: '20'))
        skipDefaultCheckout(true)
    }

    stages {

        stage('Checkout') {
            steps {
                checkout scm
                echo 'Source code downloaded successfully'
            }
        }

        stage('Frontend CI') {
            steps {
                dir('FrontEnd') {
                    sh 'npm ci'
                    sh 'npm run lint'
                    sh 'npm run build'
                }
            }
        }

        stage('Backend CI') {
            steps {
                dir('BackEnd') {
                    sh 'npm ci --omit=dev'

                    sh """
                        find . -name '*.js' \
                        -not -path './node_modules/*' \
                        -print0 | xargs -0 -n1 node --check
                    """
                }
            }
        }

        stage('Docker Image Build') {
            environment {
                JWT_SECRET = 'ci-placeholder-secret'
                MONGO_URI = 'mongodb://ci-placeholder:27017/food-delivery'
            }

            steps {
                sh 'docker compose -p food-delivery-ci build'
            }
        }

        // CD: only main is deployed (main only receives releases from develop or hotfix/*).
        // Pushes the images built above to GitHub Container Registry (public),
        // updates the Azure Container Apps and smoke-tests the site.
        // Infrastructure: infra/ (Terraform). Setup: infra/README.md.
        stage('Deploy to Azure') {
            when {
                branch 'main'
            }

            environment {
                AZURE_TENANT_ID = credentials('azure-tenant-id')
                COMPOSE_PROJECT = 'food-delivery-ci'
            }

            steps {
                withCredentials([
                    usernamePassword(
                        credentialsId: 'azure-deploy-sp',
                        usernameVariable: 'AZURE_CLIENT_ID',
                        passwordVariable: 'AZURE_CLIENT_SECRET'
                    ),
                    usernamePassword(
                        credentialsId: 'ghcr-push',
                        usernameVariable: 'GHCR_USER',
                        passwordVariable: 'GHCR_TOKEN'
                    )
                ]) {
                    sh 'IMAGE_TAG="$GIT_COMMIT" bash infra/scripts/deploy.sh'
                }
            }
        }
    }

    post {
        success {
            echo 'Food Delivery System CI completed successfully!'
        }

        failure {
            echo 'CI FAILED! Check the failed stage.'
        }

        always {
            deleteDir()
        }
    }
}
