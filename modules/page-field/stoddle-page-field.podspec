# SPDX-License-Identifier: AGPL-3.0-or-later
require 'json'
package = JSON.parse(File.read(File.join(__dir__, 'package.json')))

Pod::Spec.new do |s|
  s.name         = 'stoddle-page-field'
  s.version      = package['version']
  s.summary      = package['description']
  s.license      = package['license']
  s.authors      = 'Stoddle'
  s.homepage     = 'https://github.com/tanay-o/Stoddle'
  s.platforms    = { :ios => '15.1' }
  s.source       = { :path => '.' }
  s.source_files = 'ios/**/*.{h,m,mm}'
  s.frameworks   = 'UIKit'
  install_modules_dependencies(s)
end
