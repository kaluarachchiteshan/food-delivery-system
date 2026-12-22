# The virtual machine that runs the site with Docker Compose
# (docker-compose.prod.yml). cloud-init installs Docker on the first boot; the
# Jenkins CD pipeline then deploys the images (scripts/deploy.sh).

# ----------------------------------------------------------------- network --

resource "azurerm_virtual_network" "main" {
  name                = "vnet-${var.project}"
  resource_group_name = azurerm_resource_group.main.name
  location            = azurerm_resource_group.main.location
  address_space       = ["10.20.0.0/16"]
  tags                = local.tags
}

resource "azurerm_subnet" "vm" {
  name                 = "snet-vm"
  resource_group_name  = azurerm_resource_group.main.name
  virtual_network_name = azurerm_virtual_network.main.name
  address_prefixes     = ["10.20.1.0/24"]
}

# Everything not listed here is blocked from the internet, the API included.
resource "azurerm_network_security_group" "vm" {
  name                = "nsg-${var.project}"
  resource_group_name = azurerm_resource_group.main.name
  location            = azurerm_resource_group.main.location
  tags                = local.tags

  security_rule {
    name                       = "allow-web"
    priority                   = 100
    direction                  = "Inbound"
    access                     = "Allow"
    protocol                   = "Tcp"
    source_port_range          = "*"
    destination_port_ranges    = ["80", "443"]
    source_address_prefix      = "Internet"
    destination_address_prefix = "*"
  }

  dynamic "security_rule" {
    for_each = var.ssh_allowed_cidr == "" ? [] : [var.ssh_allowed_cidr]
    content {
      name                       = "allow-ssh"
      priority                   = 110
      direction                  = "Inbound"
      access                     = "Allow"
      protocol                   = "Tcp"
      source_port_range          = "*"
      destination_port_range     = "22"
      source_address_prefix      = security_rule.value
      destination_address_prefix = "*"
    }
  }
}

resource "azurerm_subnet_network_security_group_association" "vm" {
  subnet_id                 = azurerm_subnet.vm.id
  network_security_group_id = azurerm_network_security_group.vm.id
}

# DNS labels are shared by everyone in the region, so add a random suffix.
resource "random_string" "dns" {
  length  = 6
  upper   = false
  special = false
}

resource "azurerm_public_ip" "vm" {
  name                = "pip-${var.project}"
  resource_group_name = azurerm_resource_group.main.name
  location            = azurerm_resource_group.main.location
  allocation_method   = "Static"
  sku                 = "Standard"
  domain_name_label   = "${var.project}-${random_string.dns.result}"
  tags                = local.tags
}

resource "azurerm_network_interface" "vm" {
  name                = "nic-${var.project}"
  resource_group_name = azurerm_resource_group.main.name
  location            = azurerm_resource_group.main.location
  tags                = local.tags

  ip_configuration {
    name                          = "main"
    subnet_id                     = azurerm_subnet.vm.id
    private_ip_address_allocation = "Dynamic"
    public_ip_address_id          = azurerm_public_ip.vm.id
  }
}

# ----------------------------------------------------------------- machine --

resource "tls_private_key" "vm" {
  algorithm = "ED25519"
}

# Changing mongo_uri or cloud-init.yaml.tftpl replaces the VM. It holds no data
# (MongoDB is on Atlas) and keeps its address; run the CD job afterwards.
resource "azurerm_linux_virtual_machine" "main" {
  name                  = "vm-${var.project}"
  resource_group_name   = azurerm_resource_group.main.name
  location              = azurerm_resource_group.main.location
  size                  = var.vm_size
  admin_username        = "azureuser"
  network_interface_ids = [azurerm_network_interface.vm.id]
  tags                  = local.tags

  # Key only: password sign-in is disabled by default.
  admin_ssh_key {
    username   = "azureuser"
    public_key = tls_private_key.vm.public_key_openssh
  }

  custom_data = base64encode(templatefile("${path.module}/cloud-init.yaml.tftpl", {
    # Single quotes stop docker compose from expanding "$" inside a value.
    env_file = base64encode(<<-ENV
      SITE_ADDRESS='${azurerm_public_ip.vm.fqdn}'
      MONGO_URI='${var.mongo_uri}'
      JWT_SECRET='${random_password.jwt_secret.result}'
    ENV
    )
  }))

  os_disk {
    caching              = "ReadWrite"
    storage_account_type = "Premium_LRS"
    disk_size_gb         = 64
  }

  source_image_reference {
    publisher = "Canonical"
    offer     = "ubuntu-24_04-lts"
    sku       = "server"
    version   = "latest"
  }

  lifecycle {
    # A newer Ubuntu image must not rebuild a running server.
    ignore_changes = [source_image_reference[0].version]
  }

  depends_on = [azurerm_subnet_network_security_group_association.vm]
}
