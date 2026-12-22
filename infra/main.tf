locals {
  tags = {
    project    = var.project
    managed_by = "terraform"
  }
}

# Signs login tokens. Generated once and kept in the Terraform state.
resource "random_password" "jwt_secret" {
  length  = 48
  special = false
}

resource "azurerm_resource_group" "main" {
  name     = "rg-${var.project}"
  location = var.location
  tags     = local.tags
}
