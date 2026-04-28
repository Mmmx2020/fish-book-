#!/usr/bin/env node

const { execSync } = require('child_process');

// 设置 NODE_OPTIONS 环境变量来解决 webpack 的 OpenSSL 问题
process.env.NODE_OPTIONS = '--openssl-legacy-provider';

console.log('Building application...');

// 运行构建命令
try {
    execSync('yarn run electron:build', { stdio: 'inherit' });
    console.log('Build completed successfully!');
} catch (error) {
    console.error('Build failed:', error.message);
    process.exit(1);
}

// 构建完成后，unset NODE_OPTIONS 环境变量，然后启动应用
console.log('Starting application...');

delete process.env.NODE_OPTIONS;

try {
    execSync('yarn run electron:dev', { stdio: 'inherit' });
} catch (error) {
    console.error('Failed to start application:', error.message);
    process.exit(1);
}
