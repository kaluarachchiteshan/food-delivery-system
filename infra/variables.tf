variable "subscription_id" {
  description = "Azure subscription ID (az account show --query id -o tsv)."
  type        = string
}

variable "project" {
  description = "Short name used in every resource name. Lowercase letters and digits, 3-12 characters."
  type        = string
  default     = "fooddelivery"

  validation {
    condition     = can(regex("^[a-z][a-z0-9]{2,11}$", var.project))
    error_message = "Use 3-12 lowercase letters and digits, starting with a letter."
  }
}

variable "location" {
  description = "Azure region. Azure for Students only allows some regions; change this if you get RequestDisallowedByAzPolicy."
  type        = string
  default     = "eastasia"
}

variable "mongo_uri" {
  description = "MongoDB Atlas connection string for the backend."
  type        = string
  sensitive   = true
}
