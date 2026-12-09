//go:build !android

package main

import "embed"

//go:embed ui
var assets embed.FS
