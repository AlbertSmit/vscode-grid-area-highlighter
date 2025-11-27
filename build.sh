#!/bin/bash

# Build script for Grid Area Highlighter VSIX

# Get version from package.json
VERSION=$(node -p "require('./package.json').version")
echo "Building VSIX package for version $VERSION..."

# Create temporary directory
mkdir -p vsix_temp/extension

# Copy files
cp package.json vsix_temp/extension/
cp -r src vsix_temp/extension/

# Generate extension.vsixmanifest
cat <<EOF > vsix_temp/extension.vsixmanifest
<?xml version="1.0" encoding="utf-8"?>
<PackageManifest Version="2.0.0" xmlns="http://schemas.microsoft.com/developer/vsx-schema/2011" xmlns:d="http://schemas.microsoft.com/developer/vsx-schema-design/2011">
  <Metadata>
    <Identity Language="en-US" Id="grid-area-highlighter" Version="$VERSION" Publisher="local" />
    <DisplayName>Grid Area Highlighter</DisplayName>
    <Description>Visualizes CSS Grid Areas with unique highlights.</Description>
    <Tags>Other</Tags>
    <Categories>Other</Categories>
    <GalleryFlags>Public</GalleryFlags>
    <Badges></Badges>
    <Properties>
      <Property Id="Microsoft.VisualStudio.Code.Engine" Value="^1.80.0" />
    </Properties>
  </Metadata>
  <Installation>
    <InstallationTarget Id="Microsoft.VisualStudio.Code" />
  </Installation>
  <Dependencies />
  <Assets>
    <Asset Type="Microsoft.VisualStudio.Code.Manifest" Path="extension/package.json" Addressable="true" />
  </Assets>
</PackageManifest>
EOF

# Generate [Content_Types].xml
cat <<EOF > vsix_temp/[Content_Types].xml
<?xml version="1.0" encoding="utf-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="vsixmanifest" ContentType="text/xml" />
  <Default Extension="json" ContentType="application/json" />
  <Default Extension="js" ContentType="application/javascript" />
  <Default Extension="xml" ContentType="text/xml" />
  <Default Extension="txt" ContentType="text/plain" />
</Types>
EOF

# Zip files
cd vsix_temp
zip -r ../dist/grid-area-highlighter-$VERSION.vsix *
cd ..

# Cleanup
rm -rf vsix_temp

echo "Build complete: grid-area-highlighter-$VERSION.vsix"
