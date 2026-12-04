# Lets the GitHub Actions CD workflow sign in to Azure without any password or
# client secret (OpenID Connect). It uses a managed identity, not an Entra ID
# app registration, so it works even when the university directory does not
# let students create app registrations / service principals.

data "azurerm_client_config" "current" {}

resource "azurerm_user_assigned_identity" "github" {
  name                = "id-${var.project}-github-deploy"
  resource_group_name = azurerm_resource_group.main.name
  location            = azurerm_resource_group.main.location
  tags                = local.tags
}

# Only jobs in this repository's "production" environment can use it.
resource "azurerm_federated_identity_credential" "github" {
  name                = "github-${var.github_environment}"
  resource_group_name = azurerm_resource_group.main.name
  parent_id           = azurerm_user_assigned_identity.github.id
  audience            = ["api://AzureADTokenExchange"]
  issuer              = "https://token.actions.githubusercontent.com"
  subject             = "repo:${var.github_repository}:environment:${var.github_environment}"
}

# Push images to the registry.
resource "azurerm_role_assignment" "github_acr_push" {
  scope                = azurerm_container_registry.main.id
  role_definition_name = "AcrPush"
  principal_id         = azurerm_user_assigned_identity.github.principal_id
}

# Update the container apps (only inside this resource group).
resource "azurerm_role_assignment" "github_rg_contributor" {
  scope                = azurerm_resource_group.main.id
  role_definition_name = "Contributor"
  principal_id         = azurerm_user_assigned_identity.github.principal_id
}
