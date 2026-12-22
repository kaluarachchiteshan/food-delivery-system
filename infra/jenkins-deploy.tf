# The identity the Jenkins CD pipeline (Jenkinsfile.cd) signs in with.
# It can update resources in this resource group only, nothing else in the
# subscription. (Images come from Docker Hub, pushed by the CI pipeline.)

data "azurerm_client_config" "current" {}
data "azuread_client_config" "current" {}

resource "azuread_application" "jenkins" {
  display_name = "sp-${var.project}-jenkins-deploy"
  owners       = [data.azuread_client_config.current.object_id]
}

resource "azuread_service_principal" "jenkins" {
  client_id = azuread_application.jenkins.client_id
  owners    = [data.azuread_client_config.current.object_id]
}

resource "azuread_application_password" "jenkins" {
  application_id = azuread_application.jenkins.id
  display_name   = "jenkins"
}

# Run the deploy script on the VM (az vm run-command), only inside this resource group.
resource "azurerm_role_assignment" "jenkins_rg_contributor" {
  scope                            = azurerm_resource_group.main.id
  role_definition_name             = "Contributor"
  principal_id                     = azuread_service_principal.jenkins.object_id
  skip_service_principal_aad_check = true
}
