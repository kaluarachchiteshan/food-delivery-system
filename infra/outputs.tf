output "website_url" {
  description = "Public URL of the site."
  value       = "https://${azurerm_container_app.frontend.ingress[0].fqdn}"
}

output "resource_group" {
  value = azurerm_resource_group.main.name
}

# Values for the Jenkins credentials (scripts/jenkins-credentials.sh prints them).
output "jenkins_azure_client_id" {
  value = azuread_application.jenkins.client_id
}

output "jenkins_azure_client_secret" {
  value     = azuread_application_password.jenkins.value
  sensitive = true
}

output "azure_tenant_id" {
  value = data.azurerm_client_config.current.tenant_id
}
