terraform {
  required_version = ">= 1.6"

  required_providers {
    azurerm = {
      source  = "hashicorp/azurerm"
      version = "~> 4.20"
    }
    azuread = {
      source  = "hashicorp/azuread"
      version = "~> 3.0"
    }
    random = {
      source  = "hashicorp/random"
      version = "~> 3.6"
    }
    tls = {
      source  = "hashicorp/tls"
      version = "~> 4.0"
    }
  }

  # State lives in an Azure storage account, so any PC (a lab PC included)
  # can run Terraform and nothing is lost when the PC is wiped.
  # Values come from backend.hcl: terraform init -backend-config=backend.hcl
  backend "azurerm" {}
}

provider "azurerm" {
  features {}
  subscription_id = var.subscription_id

  # Student subscriptions often may not register every provider Terraform
  # would try. scripts/bootstrap.sh registers the few this project needs.
  resource_provider_registrations = "none"
}

# Creates the service principal Jenkins deploys with.
provider "azuread" {}
