output "website_url" {
  description = "Public URL of the site."
  value       = "https://${azurerm_public_ip.vm.fqdn}"
}

output "resource_group" {
  value = azurerm_resource_group.main.name
}

output "vm_public_ip" {
  value = azurerm_public_ip.vm.ip_address
}

# Only useful when ssh_allowed_cidr is set (see README.md).
output "vm_ssh_private_key" {
  value     = tls_private_key.vm.private_key_openssh
  sensitive = true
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
