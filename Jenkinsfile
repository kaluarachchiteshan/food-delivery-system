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
