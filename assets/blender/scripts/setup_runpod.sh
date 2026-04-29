#!/bin/bash
# Setup script for RunPod Blender pod
# Run after starting the pod: bash /workspace/setup.sh

echo "Installing Blender dependencies..."
apt-get update -qq
apt-get install -y -qq libxi6 libxxf86vm1 libxfixes3 libxrender1 libgl1 libgomp1 \
    libxkbcommon0 libsm6 libice6 libegl1 libgles2 libwayland-client0 \
    libwayland-egl1 libwayland-cursor0 libdecor-0-0 libepoxy0

echo "Checking Blender..."
if [ -f /workspace/blender-5.0.1-linux-x64/blender ]; then
    echo "Blender 5.0.1 found at /workspace/blender-5.0.1-linux-x64/blender"
    /workspace/blender-5.0.1-linux-x64/blender --version
else
    echo "Blender not found! Downloading 5.0.1..."
    cd /workspace
    wget -q https://mirror.clarkson.edu/blender/release/Blender5.0/blender-5.0.1-linux-x64.tar.xz -O blender5.tar.xz
    tar xf blender5.tar.xz && rm blender5.tar.xz
    echo "Blender 5.0.1 installed."
fi

echo "Setup complete!"
