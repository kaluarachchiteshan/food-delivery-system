output "website_url" {
  description = "Public URL of the site."
  value       = "https://${azurerm_container_app.frontend.ingress[0].fqdn}"
}

output "resource_group" {
  value = azurerm_resource_group.main.name
}

output "acr_name" {
  value = azurerm_container_registry.main.name
}

# Paste these into GitHub: Settings > Secrets and variables > Actions > Variables.
# None of them is a secret. scripts/github-variables.sh prints them as gh commands.
output "github_actions_variables" {
  description = "Repository variables the CD workflow reads."
  value = {
    AZURE_CLIENT_ID       = azurerm_user_assigned_identity.github.client_id
    AZURE_TENANT_ID       = data.azurerm_client_config.current.tenant_id
    AZURE_SUBSCRIPTION_ID = var.subscription_id
    AZURE_RESOURCE_GROUP  = azurerm_resource_group.main.name
    ACR_NAME              = azurerm_container_registry.main.name
    BACKEND_APP_NAME      = azurerm_container_app.backend.name
    FRONTEND_APP_NAME     = azurerm_container_app.frontend.name
  }
}
